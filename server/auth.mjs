import { DatabaseSync } from 'node:sqlite';
import {randomBytes, scrypt, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
const derive=promisify(scrypt), digest=x=>createHash('sha256').update(x).digest();
let db;
function store(){
  if(!db){
    const file=process.env.BMC_AUTH_DB || (!process.env.VERCEL && 'work/private/accounts.sqlite');
    if(!file) throw Error('Persistent auth storage required');
    mkdirSync(dirname(file),{recursive:true,mode:0o700});
    db=new DatabaseSync(file);
    db.exec('CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,salt TEXT,hash TEXT); CREATE TABLE IF NOT EXISTS sessions(token BLOB PRIMARY KEY,email TEXT,admin INTEGER,expires INTEGER)');
  }
  return db;
}
export function identity(req){
  const token=req.headers.cookie?.match(/(?:^|; )bmc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!token)return null;
  const row=store().prepare('SELECT email,admin FROM sessions WHERE token=? AND expires>?').get(digest(token),Date.now());
  if(!row)return null;
  return {email:row.email,admin:Boolean(row.admin && row.email===process.env.BMC_ADMIN_EMAIL?.trim().toLowerCase() && process.env.BMC_ADMIN_PASSWORD)};
}
const failures=new Map();
export async function auth(req,res){
  const reply=(s,data)=>{res.writeHead(s,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try{
    if(req.method==='GET')return reply(200,{user:identity(req)});
    if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['sec-fetch-site']==='cross-site')return reply(403,{error:'Invalid request.'});
    let data=req.body;
    if(data===undefined){let raw='';for await(const part of req){raw+=part;if(raw.length>4096)return reply(413,{});}data=JSON.parse(raw);}
    if(typeof data==='string')data=JSON.parse(data);
    const {action,password}=data;
    if(action==='admin')return identity(req)?.admin?reply(200,{products:6,customers:store().prepare('SELECT COUNT(*) AS n FROM users').get().n}):reply(403,{error:'Admin access required.'});
    if(action==='logout'){
      const token=req.headers.cookie?.match(/(?:^|; )bmc_session=([a-f0-9]{64})/)?.[1];
      if(token)store().prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
      res.setHeader('Set-Cookie','bmc_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');return reply(200,{});
    }
    const email=String(data.email||'').trim().toLowerCase();
    if(!['login','signup'].includes(action)||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||typeof password!=='string'||!password.length||password.length>256)return reply(400,{error:'Enter a valid email and password.'});
    const ip=req.socket.remoteAddress, now=Date.now();
    const attempts=(failures.get(ip)||[]).filter(t=>now-t<600000);
    if(attempts.length>=30)return reply(429,{error:'Please try again in ten minutes.'});
    failures.set(ip,[...attempts,now]);
    const admin=email===process.env.BMC_ADMIN_EMAIL?.trim().toLowerCase();
    let valid=false;
    if(admin){
      valid=action==='login' && !!process.env.BMC_ADMIN_PASSWORD && timingSafeEqual(digest(password),digest(process.env.BMC_ADMIN_PASSWORD));
    }else if(action==='signup'){
      if(password.length<10)return reply(400,{error:'Choose a password of at least 10 characters.'});
      const salt=randomBytes(16).toString('hex'),hash=await derive(password,salt,64);
      valid=!!store().prepare('INSERT OR IGNORE INTO users VALUES(?,?,?)').run(email,salt,hash.toString('hex')).changes;
    }else{
      const row=store().prepare('SELECT salt,hash FROM users WHERE email=?').get(email);
      const hash=await derive(password,row?.salt||'missing-user',64);
      valid=!!row && timingSafeEqual(hash,Buffer.from(row.hash,'hex'));
    }
    if(!valid)return reply(401,{error:'Unable to sign in with those details.'});
    const token=randomBytes(32).toString('hex');
    store().prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(digest(token),email,Number(admin),now+86400000);
    res.setHeader('Set-Cookie','bmc_session='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400'+(process.env.NODE_ENV==='production'?'; Secure':''));
    return reply(200,{user:{email,admin}});
  }catch{return reply(503,{error:'Accounts are unavailable. Please try again later.'});}
}
