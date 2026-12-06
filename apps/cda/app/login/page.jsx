"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../utils/supabase/client";

export default function LoginPage() {
  const [db] = useState(() => createClient());
  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setMode("update");
        setMessage("Choose a new password for your account.");
        setError("");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [db]);

  async function submit(event) {
    event.preventDefault(); setLoading(true); setMessage(""); setError("");
    try {
      if (mode === "update") {
        const { error: updateError } = await db.auth.updateUser({ password });
        if (updateError) throw updateError;
        await db.auth.signOut();
        setPassword("");
        setMode("signin");
        setMessage("Your password was updated. Sign in with your new password.");
      } else if (mode === "signup") {
        const { error: signUpError } = await db.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name.trim() } } });
        if (signUpError) throw signUpError;
        setMessage("Check your email and confirm your account. Then return here to sign in; we will link it to your registered resident record.");
      } else if (mode === "reset") {
        const { error: resetError } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/login" });
        if (resetError) throw resetError;
        setMessage("If an account exists for this email, a password reset link has been sent.");
      } else {
        const { error: signInError } = await db.auth.signInWithPassword({ email: email.trim(), password });
        if (signInError) throw signInError;
        window.location.replace("/");
      }
    } catch (e) { setError(e.message || "Unable to connect. Please try again."); }
    finally { setLoading(false); }
  }

  const heading = mode === "signup" ? "Create resident account" : mode === "reset" ? "Reset your password" : mode === "update" ? "Choose a new password" : "Welcome back";
  return <main className="login-screen">
    <section className="login-card">
      <a className="login-brand" href="/"><span className="brand-symbol">R</span><span><strong>RegalCommunity</strong><small>Hub</small></span></a>
      <span className="eyebrow">YOUR COMMUNITY, CONNECTED</span>
      <h1>{heading}</h1>
      <p className="login-intro">{mode === "signup" ? "Use the email address registered with your community." : mode === "reset" ? "Enter your account email to receive a secure reset link." : mode === "update" ? "Set a new password, then sign in again." : "Sign in to manage your community or access your resident account."}</p>
      <form onSubmit={submit} className="login-form">
        {mode === "signup" && <label className="field"><span>Full name</span><input value={name} onChange={(e)=>setName(e.target.value)} autoComplete="name" required /></label>}
        <label className="field"><span>Email address</span><input type="email" value={email} onChange={(e)=>setEmail(e.target.value)} autoComplete="email" required /></label>
        {mode !== "reset" && <label className="field"><span>{mode==="update"?"New password":"Password"}</span><span className="password-wrap"><input type={showPassword?"text":"password"} value={password} onChange={(e)=>setPassword(e.target.value)} autoComplete={mode==="signin"?"current-password":"new-password"} minLength={8} required /><button type="button" onClick={()=>setShowPassword(!showPassword)}>{showPassword?"Hide":"Show"}</button></span></label>}
        {error&&<p className="notice error">{error}</p>}{message&&<p className="notice success">{message}</p>}
        <button className="button primary login-submit" disabled={loading}>{loading?"Please wait…":mode==="signup"?"Create account":mode==="reset"?"Send reset link":mode==="update"?"Update password":"Sign in"}</button>
      </form>
      <div className="login-links">{mode==="signin"?<><button onClick={()=>{setMode("reset");setMessage("");setError("");}}>Forgot password?</button><button onClick={()=>{setMode("signup");setMessage("");setError("");}}>Create resident account</button></>:<button onClick={()=>{setMode("signin");setMessage("");setError("");}}>Back to sign in</button>}</div>
      <div className="login-footer">A product of RegalTech Solutions<br/>Powered by Regal Premium Company Limited</div>
    </section>
  </main>;
}
