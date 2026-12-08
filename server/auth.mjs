import {database,profile,changeProfile,listCatalogue,saveProduct,deleteProduct} from './database.mjs';
import {randomBytes, scrypt, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt), digest=x=>createHash('sha256').update(x).digest();
export async function identity(req){
  const token=req.headers.cookie?.match(/(?:^|; )bmc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!token)return null;
  const row=await (await database()).collection('sessions').findOne({_id:digest(token).toString('hex'),expires:{$gt:new Date()}});
  if(!row)return null;
  return {email:row.email,admin:Boolean(row.admin && row.email===process.env.BMC_ADMIN_EMAIL?.trim().toLowerCase() && process.env.BMC_ADMIN_PASSWORD)};
}
const failures=new Map();
export async function auth(req,res){
  const reply=(s,data)=>{res.writeHead(s,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  try{
    if(req.method==='GET')return reply(200,{user:await identity(req)});
    if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['sec-fetch-site']==='cross-site')return reply(403,{error:'Invalid request.'});
    let data=req.body;
    if(data===undefined){let raw='';for await(const part of req){raw+=part;if(raw.length>4096)return reply(413,{});}data=JSON.parse(raw);}
    if(typeof data==='string')data=JSON.parse(data);
    const {action,password}=data;
    const db=await database();
    const profileActions=['bag','wish','address-save','address-delete','address-default','profile-name','reorder'];
    const adminActions=['admin','admin-product-save','admin-product-delete'];
    if([...adminActions,'profile','password','logout-all',...profileActions].includes(action)){
      const user=await identity(req);
      if(!user)return reply(401,{error:'Please sign in.'});
      if(adminActions.includes(action)){
        if(!user.admin)return reply(403,{error:'Admin access required.'});
        if(action==='admin-product-save'){
          const saved=await saveProduct(db,data.product);
          if(saved.error)return reply(400,{error:saved.error});
          return reply(200,{product:saved.product,catalogue:saved.catalogue,products:saved.catalogue.length});
        }
        if(action==='admin-product-delete'){
          const removed=await deleteProduct(db,data.id);
          if(!removed)return reply(404,{error:'Product not found.'});
          return reply(200,{catalogue:removed.catalogue,products:removed.catalogue.length});
        }
        const [catalogue,customers,ordersCount,revenueAgg,recentOrders]=await Promise.all([
          listCatalogue(db),
          db.collection('users').countDocuments(),
          db.collection('orders').countDocuments({status:'confirmed'}),
          db.collection('orders').aggregate([{$match:{status:'confirmed'}},{$group:{_id:null,total:{$sum:'$total'}}}]).toArray(),
          db.collection('orders').find({status:'confirmed'},{projection:{_id:0,number:1,email:1,total:1,method:1,createdAt:1,lines:1,address:1}}).sort({createdAt:-1}).limit(8).toArray()
        ]);
        return reply(200,{products:catalogue.length,catalogue,customers,ordersCount,revenue:revenueAgg[0]?.total||0,recentOrders});
      }
      if(action==='profile'){
        const {cart,wish,addresses,displayName,revision}=await profile(db,user.email);
        const orders=await db.collection('orders').find({email:user.email,status:'confirmed'},{projection:{_id:0,number:1,total:1,method:1,address:1,paymentId:1,createdAt:1,lines:1}}).sort({createdAt:-1}).toArray();
        return reply(200,{cart,wish,addresses,displayName,revision,orders});
      }
      if(action==='password'){
        if(user.admin)return reply(403,{error:'Administrator password is managed via environment settings.'});
        const {currentPassword,newPassword}=data;
        if(typeof currentPassword!=='string'||typeof newPassword!=='string'||newPassword.length<10||newPassword.length>256)return reply(400,{error:'Choose a new password of at least 10 characters.'});
        const row=await db.collection('users').findOne({_id:user.email});
        const valid=!!row && timingSafeEqual(await derive(currentPassword,row.salt,64),Buffer.from(row.hash,'hex'));
        if(!valid)return reply(401,{error:'Current password is incorrect.'});
        const salt=randomBytes(16).toString('hex'), hash=await derive(newPassword,salt,64);
        await db.collection('users').updateOne({_id:user.email},{$set:{salt,hash:hash.toString('hex'),updatedAt:new Date()}});
        const token=req.headers.cookie?.match(/(?:^|; )bmc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
        const currentId=token?digest(token).toString('hex'):null;
        await db.collection('sessions').deleteMany(currentId?{email:user.email,_id:{$ne:currentId}}:{email:user.email});
        return reply(200,{updated:true});
      }
      if(action==='logout-all'){
        const token=req.headers.cookie?.match(/(?:^|; )bmc_session=([a-f0-9]{64})(?:;|$)/)?.[1];
        const currentId=token?digest(token).toString('hex'):null;
        const removed=await db.collection('sessions').deleteMany(currentId?{email:user.email,_id:{$ne:currentId}}:{email:user.email});
        return reply(200,{revoked:removed.deletedCount});
      }
      const changed=await changeProfile(db,user.email,data);
      return changed?reply(200,changed):reply(400,{error:'Please check your details and try again.'});
    }
    if(action==='logout'){
      const token=req.headers.cookie?.match(/(?:^|; )bmc_session=([a-f0-9]{64})/)?.[1];
      if(token)await db.collection('sessions').deleteOne({_id:digest(token).toString('hex')});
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
      valid=(await db.collection('users').updateOne({_id:email},{$setOnInsert:{salt,hash:hash.toString('hex'),createdAt:new Date()}},{upsert:true})).upsertedCount===1;
    }else{
      const row=await db.collection('users').findOne({_id:email});
      const hash=await derive(password,row?.salt||'missing-user',64);
      valid=!!row && timingSafeEqual(hash,Buffer.from(row.hash,'hex'));
    }
    if(!valid)return reply(401,{error:'Unable to sign in with those details.'});
    const token=randomBytes(32).toString('hex');
    await db.collection('sessions').insertOne({_id:digest(token).toString('hex'),email,admin,expires:new Date(now+86400000)});
    res.setHeader('Set-Cookie','bmc_session='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400'+(process.env.NODE_ENV==='production'?'; Secure':''));
    return reply(200,{user:{email,admin}});
  }catch{return reply(503,{error:'Accounts are unavailable. Please try again later.'});}
}
