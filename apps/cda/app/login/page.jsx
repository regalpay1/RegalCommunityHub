"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

export default function LoginPage() {
  const [signup,setSignup]=useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function login(e) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      );

      const { error } = await (signup ? supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+"/login"}}) : supabase.auth.signInWithPassword({
        email,
        password
      }));

      if (error) setMessage(error.message); else if(signup) setMessage("Check your email to confirm your account, then sign in."); else window.location.replace("/");
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{minHeight:"100vh",display:"grid",placeItems:"center",background:"#f1f5f9",padding:20,fontFamily:"Arial"}}>
      <form onSubmit={login} style={{background:"white",padding:30,borderRadius:16,width:"100%",maxWidth:380,boxSizing:"border-box",boxShadow:"0 8px 30px #00000015"}}>
        <h1 style={{color:"#102653"}}>RegalCommunity Hub</h1>
        <p>Community Administration Portal</p>
        <h2>{signup?"Create account":"Welcome Back"}</h2>

        <label htmlFor="email">Email Address</label>
        <input id="email" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required style={{width:"100%",padding:12,margin:"8px 0 18px",boxSizing:"border-box"}} />

        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete={signup?"new-password":"current-password"} minLength={signup?8:undefined} value={password} onChange={e=>setPassword(e.target.value)} required style={{width:"100%",padding:12,margin:"8px 0 18px",boxSizing:"border-box"}} />

        <button disabled={loading} style={{width:"100%",padding:14,background:"#102653",color:"white",border:0,borderRadius:8}}>
          {loading ? "Please wait..." : signup?"Create account":"Sign In"}
        </button>

        <button type="button" onClick={()=>{setSignup(!signup);setMessage("")}}>{signup?"Back to sign in":"Create an account"}</button><p role="status">{message}</p>
        <small>Powered by Regal Premium Company Limited</small>
      </form>
    </main>
  );
}
