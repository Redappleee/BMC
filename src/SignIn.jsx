import React,{useState} from 'react';
export async function accountRequest(action,values={}){
  const options = action
    ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values}),signal:AbortSignal.timeout(30000)}
    : {cache:'no-store',signal:AbortSignal.timeout(30000)};
  try{
    const response=await fetch('/api/auth',options);
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.error||'Please try again.');
    return data;
  }catch(err){
    if(err?.name==='TimeoutError'||err?.name==='AbortError')throw Error('The server took too long to respond. Please retry.');
    throw err;
  }
}
export function SignIn({done,pending}){
  const [signup,setSignup]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    try{const {user}=await accountRequest(signup?'signup':'login',Object.fromEntries(new FormData(e.currentTarget)));await done(user);}
    catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <main className="signin"><div className="signin-image" aria-hidden="true"/><section>
    <p className="kicker">Bhai Miyan Chakki · My account</p><h1>{signup?'Join the pantry.':'Welcome back.'}</h1>
    <p>{pending?'Sign in to add '+pending.name+' to your bag.':'Sign in to shop and view your account.'}</p>
    <form onSubmit={submit}><label>Email address<input name="email" type="email" autoComplete="email" required/></label>
    <label>Password<input name="password" type="password" autoComplete={signup?'new-password':'current-password'} minLength={signup?10:1} required/></label>
    {signup&&<small>Use at least 10 characters.</small>}{error&&<p role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Sign in'} →</button></form>
    <button className="underlink" onClick={()=>{setSignup(!signup);setError('');}}>{signup?'Already registered? Sign in':'New here? Create an account'}</button>
  </section></main>;
}
