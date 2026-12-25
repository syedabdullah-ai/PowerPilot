import React, {useState, useEffect} from "react";
import {UserRound, X, LogOut} from "lucide-react";
import {googleLogin, registerEmail, loginEmail, resetPassword, logout, checkVerification, resendVerification, importLocalSnapshot} from "./account-store.js";
import {readSnapshot} from "./home-storage.js";

function friendly(error) {
  const code=error?.code;
  if (code==="auth/popup-closed-by-user") return "Sign-in was cancelled.";
  if (code==="auth/popup-blocked") return "Allow pop-ups and try Google sign-in again.";
  if (code==="auth/invalid-credential" || code==="auth/wrong-password" || code==="auth/user-not-found") return "The email or password is incorrect.";
  if (code==="auth/email-already-in-use") return "An account with that email already exists. Try signing in.";
  if (code==="auth/account-exists-with-different-credential") return "This email already uses another sign-in method. Sign in using that method first.";
  if (code==="auth/network-request-failed") return "Network unavailable. Try again when connected.";
  if (code==="auth/too-many-requests") return "Too many attempts. Please wait and try again later.";
  return error?.message || "The action could not be completed.";
}
export default function Account({session, busy, refreshAccount}) {
  const user=session.user, verified=session.verified;
  const [open,setOpen]=useState(!!user&&!verified);
  const [register,setRegister]=useState(false);
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [working,setWorking]=useState(false);
  const [message,setMessage]=useState("");
  const [failure,setFailure]=useState(false);
  const localSnapshot=()=>{try{return readSnapshot(window.localStorage,"home");}catch{return null;}};
  useEffect(()=>{setPassword("");setMessage("");},[register]);
  useEffect(()=>{
    if(!open)return;
    const fn=e=>{if(e.key==="Escape"&&!working)setOpen(false);};
    document.addEventListener("keydown",fn);
    return ()=>document.removeEventListener("keydown",fn);
  },[open,working]);
  async function act(fn, success) {
    setWorking(true);setMessage("");setFailure(false);
    try {const result=await fn(); if(success) setMessage(typeof success==="function"?success(result):success);}
    catch(error){setFailure(true);setMessage(friendly(error));}
    finally{setWorking(false);}
  }
  const label=user?(verified?"Account":"Verify email"):"Sign in";
  return <>
    <button className="account-toggle" aria-label={label} title={label} onClick={()=>{setOpen(true);setMessage("");}} disabled={busy}><UserRound aria-hidden="true"/><span>{label}</span></button>
    {open&&<div className="account-overlay" onClick={()=>!working&&setOpen(false)}>
      <section className="account-dialog" role="dialog" aria-modal="true" aria-labelledby="account-title" onClick={e=>e.stopPropagation()}>
        <div className="row"><h2 id="account-title">{user ? "Your PowerPilot account" : register ? "Create your account" : "Sign in to PowerPilot"}</h2><button aria-label="Close account" disabled={working} onClick={()=>setOpen(false)}><X/></button></div>
        {!user?<>
          <p>Use an account to save your My Home data in the cloud. Demo and local guest mode remain free to use without signing in.</p>
          <button className="account-google" disabled={working} onClick={()=>act(googleLogin)}><span className="google-g" aria-hidden="true">G</span> Continue with Google</button>
          <div className="account-divider"><span>or use email</span></div>
          <form onSubmit={e=>{e.preventDefault();act(()=>register?registerEmail(email.trim(),password):loginEmail(email.trim(),password));}}>
            <label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
            <label>Password<input type="password" autoComplete={register?"new-password":"current-password"} required minLength={register?8:undefined} value={password} onChange={e=>setPassword(e.target.value)} /></label>
            <button type="submit" className="primary account-submit" disabled={working}>{working?"Please wait…":register?"Create account":"Sign in"}</button>
          </form>
          <div className="row account-actions"><button onClick={()=>setRegister(v=>!v)} disabled={working}>{register?"Already have an account? Sign in":"New here? Register"}</button>{!register&&<button disabled={working||!email.trim()} onClick={()=>act(()=>resetPassword(email.trim()),"If this email has an account, check your inbox for a reset link.")}>Forgot password?</button>}</div>
        </>:<>
          <p><strong>{user.displayName||user.email}</strong><br/><small>{user.email}</small></p>
          {!verified?<div className="box">
            <b>Verify your email</b><p>Check your inbox and spam folder for the verification link. Once verified, your private cloud workspace will unlock.</p>
            <button className="primary" disabled={working} onClick={()=>act(async()=>{const ok=await checkVerification();if(ok)refreshAccount();return ok;},ok=>ok?"Email verified.":"Not verified yet. Open the verification link first.")}>I've verified my email</button>
            <button disabled={working} onClick={()=>act(resendVerification,"Verification email requested.")}>Resend verification</button>
          </div>:<>
            <div className="box"><b>Cloud workspace enabled</b><p>My Home data belongs to this verified account and is saved after each successful edit. You can access it from another device by signing in.</p></div>
            {localSnapshot()&&<button disabled={busy||working} onClick={()=>{if(!window.confirm("Copy this browser's local My Home data into your signed-in account? Existing account data will not be overwritten."))return;act(async()=>{await importLocalSnapshot(user.uid,localSnapshot());window.location.reload();},"Local data imported.");}}>Import local My Home into this account</button>}
          </>}
          <button disabled={working||busy} onClick={()=>act(logout)}><LogOut/> Sign out</button>
        </>}
        {message&&<p role={failure?"alert":"status"} className={failure?"account-error":""}>{message}</p>}
      </section>
    </div>}
  </>;
}
