"use client";
import {useEffect,useState} from "react";
export default function Login(){
 const [mode,setMode]=useState("login"),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[token,setToken]=useState(""),[name,setName]=useState("");
 useEffect(()=>{fetch("/api/status").then(r=>r.json()).then(r=>{if(r.setupRequired)setMode("setup");if(r.error)setError(r.error.message||r.error)}).catch(()=>setError("Database connection unavailable."));},[]);
 async function submit(e){e.preventDefault();setBusy(true);setError("");try{
  const r=await fetch("/api/"+mode,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,password,token,name})});
  const v=await r.json();if(!r.ok)throw Error(v.error?.message||"Sign-in failed");window.location.replace("/workspace");
 }catch(e){setError(e.message);}finally{setBusy(false);}}
 return <main className="auth"><small>REGALCOMMUNITY HUB</small><h1>{mode==="setup"?"Set up CDC":"CDC sign in"}</h1>
 <p>{mode==="setup"?"Create the first administrator using your one-time setup code.":"Sign in with your executive account."}</p>
 <form onSubmit={submit}>
 {mode==="setup"&&<><label>Setup code<input required type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)}/></label>
 <label>CDC name<input required value={name} onChange={e=>setName(e.target.value)}/></label></>}
 <label>Email<input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label>Password<input type="password" required minLength={mode==="setup"?12:1} autoComplete={mode==="setup"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)}/></label>
 <button disabled={busy}>{busy?"Please wait…":mode==="setup"?"Create administrator":"Sign in"}</button>
 </form>{error&&<p role="alert" className="error">{error}</p>}</main>;
}
