"use client";
import {useEffect,useState} from "react";

const roleNames={admin:"Administrator",chairman:"Chairman",secretary:"Secretary",treasurer:"Treasurer",financial_secretary:"Financial Secretary",pro:"Public Relations Officer",executive:"Executive"};
export default function Directory({db,cdc,role,section,cdas,refresh}){
 const [legacy,setLegacy]=useState([]),[members,setMembers]=useState([]),[form,setForm]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function load(){
  const a=await db.rpc("cdc_ws_legacy",{p_cdc:cdc});if(a.error)throw a.error;setLegacy(a.data||[]);
  if(role==="admin"){const b=await db.rpc("cdc_ws_members",{p_cdc:cdc});if(b.error)throw b.error;setMembers(b.data||[]);}
 }
 useEffect(()=>{setForm(null);setError("");load().catch(e=>setError(e.message));},[cdc,section]);
 function edit(kind,row=null){
  const values=kind==="cda"?{name:row?.name||"",address:row?.address||""}:kind==="executive"?Object.fromEntries(["full_name","position","phone","email","tenure_start","tenure_end"].map(k=>[k,row?.[k]||""])):{user_id:"",role:"executive"};
  setForm({kind,id:row?.id||null,values});setError("");
 }
 async function save(e){
  e.preventDefault();if(busy)return;setBusy(true);setError("");
  try{
   const r=form.kind==="new_member"?await db.rpc("cdc_ws_create_member",{p_cdc:cdc,...form.values}):form.kind==="member"?await db.rpc("cdc_ws_set_member",{p_cdc:cdc,p_user:form.values.user_id,p_role:form.values.role||null}):
    await db.rpc("cdc_ws_directory",{p_cdc:cdc,p_kind:form.kind,p_id:form.id,p_values:form.values});
   if(r.error)throw r.error;setForm(null);await load();await refresh(cdc);
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 const canEdit=["admin","secretary"].includes(role);
 const rows=section==="directory"?cdas:legacy.filter(x=>x.kind==="executive").map(x=>x.record);
 const kind=section==="directory"?"cda":"executive";
 return <section className="cw-panel">
  {error&&<p className="cw-error" role="alert">{error}</p>}
  {section==="members"?<>
   <h2>Workspace access</h2><p>Assign roles to existing Supabase Auth users using their user ID. Your own access cannot be changed here.</p>
   <div className="cw-actions"><button onClick={()=>edit("member")}>+ Assign existing account</button>
   <button onClick={()=>setForm({kind:"new_member",values:{name:"",email:"",password:"",role:"executive"}})}>+ Create officer account</button></div>
   {members.map(m=><div className="cw-row" key={m.user_id}><b>{m.email||m.user_id}</b><small>{roleNames[m.role]} · {m.user_id}</small>
    <div className="cw-actions"><button onClick={()=>setForm({kind:"member",values:{user_id:m.user_id,role:m.role}})}>Change role</button>
    <button onClick={()=>setForm({kind:"member",values:{user_id:m.user_id,role:""}})}>Remove access</button></div></div>)}
  </>:<>
   <h2>{kind==="cda"?"Affiliated CDAs":"Executive directory"}</h2>
   {canEdit&&<button onClick={()=>edit(kind)}>+ Register {kind==="cda"?"CDA":"executive"}</button>}
   {rows.map(r=><div className="cw-row" key={r.id}><b>{r.name||r.full_name}</b><small>{kind==="cda"?r.address:[r.position,r.phone,r.email,r.tenure_start,r.tenure_end||"Ongoing"].filter(Boolean).join(" · ")}</small>
    {canEdit&&<button onClick={()=>edit(kind,r)}>Edit</button>}</div>)}
   {!rows.length&&<p>No records yet.</p>}
  </>}
  {form&&<form className="cw-form" onSubmit={save}><h3>{["member","new_member"].includes(form.kind)?"Manage access":form.id?"Edit record":"Register record"}</h3>
   {(form.kind==="new_member"?["name","email","password","role"]:form.kind==="cda"?["name","address"]:form.kind==="executive"?["full_name","position","phone","email","tenure_start","tenure_end"]:["user_id","role"]).map(k=><label key={k}>{({name:form.kind==="new_member"?"Officer name":"CDA name",password:"Temporary password",full_name:"Full name",tenure_start:"Tenure start",tenure_end:"Tenure end",user_id:"Auth user ID"})[k]||k}
    {k==="role"?<select value={form.values[k]||""} onChange={e=>setForm({...form,values:{...form.values,role:e.target.value}})}>{form.kind==="member"&&<option value="">Remove access</option>}{Object.entries(roleNames).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select>
    :<input type={k==="password"?"password":k.startsWith("tenure_")?"date":k==="email"?"email":"text"} autoComplete={k==="password"?"new-password":undefined} minLength={k==="password"?12:undefined} required={["name","full_name","position","tenure_start","user_id","email","password"].includes(k)} value={form.values[k]||""} onChange={e=>setForm({...form,values:{...form.values,[k]:e.target.value}})}/>}
   </label>)}
   <div className="cw-actions"><button className="cw-primary" disabled={busy}>Save</button><button type="button" onClick={()=>setForm(null)}>Cancel</button></div>
  </form>}
 </section>;
}
