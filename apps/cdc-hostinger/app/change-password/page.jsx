"use client";
import {useState} from "react";
export default function ChangePassword(){
 const [old,setOld]=useState(""),[next,setNext]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function save(e){e.preventDefault();setBusy(true);try{
  const r=await fetch("/api/password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({oldPassword:old,newPassword:next})});
  const d=await r.json();if(!r.ok)throw Error(d.error?.message||"Unable to change password.");window.location.replace("/workspace");
 }catch(e){setError(e.message);}finally{setBusy(false);}}
 return <main className="auth"><h1>Change your password</h1><p>Choose a private password of at least 12 characters.</p><form onSubmit={save}>
 <label>Current password<input type="password" autoComplete="current-password" required value={old} onChange={e=>setOld(e.target.value)}/></label>
 <label>New password<input type="password" autoComplete="new-password" minLength={12} required value={next} onChange={e=>setNext(e.target.value)}/></label>
 <button disabled={busy}>Save password</button></form>{error&&<p className="error">{error}</p>}</main>;
}
