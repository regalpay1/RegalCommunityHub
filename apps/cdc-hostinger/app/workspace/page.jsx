"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {createClient} from "../../lib/client";
import "./workspace.css";
import Directory from "./directory";

const modules = {
 project:{label:"Projects",fields:[["budget","Budget (₦)","number"],["progress","Progress (%)","percent"],["contractor","Contractor"],["start_date","Start date","date"],["end_date","Target date","date"],["description","Project details","text"]]},
 document:{label:"Documents",fields:[["category","Category"],["description","Description","text"]]},
 complaint:{label:"Complaints & incidents",fields:[["category","Category"],["priority","Priority","priority"],["description","Details","text"],["assignee","Assigned officer"]]},
 levy:{label:"Dues & levies",fields:[["amount","Amount (₦)","number"],["due_date","Due date","date"],["description","Purpose","text"]]},
 payment:{label:"Collections & receipts",fields:[["levy_id","Approved levy","levy"],["amount","Amount received (₦)","number"],["date","Payment date","date"],["reference","Bank / payment reference"],["method","Payment method","method"]]},
 expense:{label:"Expenditure",fields:[["project_id","Related project (optional)","project"],["amount","Amount (₦)","number"],["date","Expense date","date"],["purpose","Purpose","text"],["payee","Payee"]]},
 meeting:{label:"Meetings & minutes",fields:[["date","Meeting date","date"],["time","Time (WAT)","time"],["venue","Venue"],["attendance","Attendance","text"],["minutes","Minutes","text"],["resolutions","Resolutions","text"]]},
 notice:{label:"Announcements",fields:[["body","Circular / notice","text"],["audience","Audience"]]},
 discussion:{label:"Excos forum",fields:[["body","Discussion","text"]]},
 reply:{label:"Forum replies",fields:[["discussion_id","Discussion","discussion"],["body","Reply","text"]]},
 notification:{label:"Notifications",fields:[["channel","Channel","channel"],["recipient","Phone or email"],["body","Message","text"]]}
};
const roles={admin:"Administrator",chairman:"Chairman",secretary:"Secretary",treasurer:"Treasurer",financial_secretary:"Financial Secretary",pro:"Public Relations Officer",executive:"Executive"};
const writeKinds={admin:Object.keys(modules),chairman:["project","complaint","discussion","reply"],secretary:["meeting","document","notice","notification","project","complaint","discussion","reply"],treasurer:["levy","payment","expense","discussion","reply"],financial_secretary:["levy","payment","expense","notice","notification","discussion","reply"],pro:["notice","notification","discussion","reply"],executive:["discussion","reply"]};
const money=n=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(n)||0);
const amount=r=>Number(r.details?.amount)||0;
const finance=["payment","expense","notification"];
const canRead=(role,k)=>!finance.includes(k)||["admin","chairman","treasurer","financial_secretary","secretary","pro"].includes(role);
const reviewKinds=["project","document","levy","payment","expense"];
const financeKinds=["levy","payment","expense"];
const statuses={draft:"Draft",pending:"Awaiting approval",approved:"Approved",rejected:"Returned",active:"Active",closed:"Closed",sent:"Marked sent"};
const choices={priority:["Low","Normal","High","Urgent"],method:["Bank transfer","Cash","Card","Other"],channel:["WhatsApp","Email"]};

export default function Workspace(){
 const [db]=useState(()=>createClient());
 const [user,setUser]=useState(null),[groups,setGroups]=useState([]),[cdc,setCdc]=useState(""),[cdas,setCdas]=useState([]);
 const [records,setRecords]=useState([]),[audit,setAudit]=useState([]),[section,setSection]=useState("dashboard");
 const [loading,setLoading]=useState(true),[error,setError]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [form,setForm]=useState(null),[query,setQuery]=useState(""),[filter,setFilter]=useState("all"),[menu,setMenu]=useState(false);
 const generation=useRef(0);
 const group=groups.find(g=>g.cdc_id===cdc),role=group?.role,uid=user?.id;
 async function init(){
  const {data,error}=await db.auth.getUser();
  if(error||!data.user){window.location.replace("/login");return;}
  if(data.user.must_change){window.location.replace("/change-password");return;}
  setUser(data.user);
  const r=await db.rpc("cdc_ws_workspaces");if(r.error)throw r.error;
  setGroups(r.data||[]);setCdc(r.data?.[0]?.cdc_id||"");
 }
 useEffect(()=>{init().catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
 async function refresh(id){
  if(!id)return;
  const token=++generation.current;
  const all=[];
  for(let offset=0;;offset+=500){
   const a=await db.from("cdc_workspace_records").select("*").eq("cdc_id",id).order("created_at",{ascending:false}).order("id").range(offset,offset+499);
   if(a.error)throw a.error;all.push(...(a.data||[]));if(a.data.length<500)break;
  }
  const [b,c]=await Promise.all([
   db.rpc("cdc_ws_cdas",{p_cdc:id}),
   ["admin","chairman","secretary"].includes(role)?db.from("cdc_workspace_audit").select("*").eq("cdc_id",id).order("created_at",{ascending:false}).limit(100):Promise.resolve({data:[]})
  ]);
  for(const x of [b,c])if(x.error)throw x.error;
  if(token===generation.current){setRecords(all);setCdas(b.data||[]);setAudit(c.data||[]);}
 }
 useEffect(()=>{
  let alive=true;
  setRecords([]);setCdas([]);setAudit([]);setForm(null);
  if(cdc&&role){setLoading(true);refresh(cdc).catch(e=>{if(alive)setError(e.message)}).finally(()=>{if(alive)setLoading(false)});}
  return()=>{alive=false};
 },[cdc,role]);
 async function mutate(action,r=null,extra={}){
  if(busy)return null;
  setBusy(true);setError("");setMessage("");
  try{
   const res=await db.rpc("cdc_ws_mutate",{p_cdc:cdc,p_action:action,p_id:r?.id||null,...extra});
   if(res.error)throw res.error;
   await refresh(cdc);
   setMessage("Changes saved successfully.");return res.data;
  }catch(e){setError(e.message);return null;}finally{setBusy(false);}
 }
 function navigate(s){setSection(s);setForm(null);setQuery("");setFilter("all");setMenu(false);setError("");setMessage("");}
 function openForm(kind,r=null,prefill={}){
  setError("");setMessage("");
  setForm({kind,id:r?.id||null,title:r?.title||"",cda:r?.cda_id||"",details:{...(r?.details||{}),...(!r?Object.fromEntries(modules[kind].fields.filter(([,,t])=>choices[t]).map(([k,,t])=>[k,t==="priority"?"Normal":choices[t][0]])):{}),...prefill}});
 }
 async function save(e){
  e.preventDefault();if(!form||busy)return;
  const details={...form.details};
  for(const [k,,t] of modules[form.kind].fields){
   if(t==="number"||t==="percent")details[k]=Number(details[k]||0);
  }
  const id=await mutate(form.id?"revise":"create",form.id?{id:form.id}:null,{
   p_kind:form.kind,p_title:form.title,p_cda:form.cda||null,p_details:details
  });
  if(id){if(form.kind==="reply"&&!form.id)await mutate("submit",{id});setForm(null);}
 }
 async function upload(r,file){
  if(!file||busy)return;
  if(file.size>10485760){setError("Maximum document size is 10 MB.");return;}
  setBusy(true);setError("");setMessage("");
  try{
   const path=cdc+"/"+r.id+"/"+crypto.randomUUID()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
   const u=await db.storage.from("cdc-workspace-documents").upload(path,file,{upsert:false});if(u.error)throw u.error;
   const a=await db.rpc("cdc_ws_mutate",{p_cdc:cdc,p_action:"attach",p_id:r.id,p_details:{file_path:path}});
   if(a.error)throw a.error;
   await refresh(cdc);setMessage("Document attached.");
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function download(r){
  try{
   const res=await db.storage.from("cdc-workspace-documents").createSignedUrl(r.details.file_path,60);
   if(res.error)throw res.error;
   window.open(res.data.signedUrl,"_blank","noopener,noreferrer");
  }catch(e){setError(e.message);}
 }
 const stats=useMemo(()=>{
  const approved=records.filter(r=>r.status==="approved");
  const levies=approved.filter(r=>r.kind==="levy");
  const payments=approved.filter(r=>r.kind==="payment");
  const total=levies.reduce((s,r)=>s+amount(r),0),received=payments.reduce((s,r)=>s+amount(r),0);
  const expense=approved.filter(r=>r.kind==="expense").reduce((s,r)=>s+amount(r),0);
  const byCda=cdas.map(c=>{
   const ls=levies.filter(r=>r.cda_id===c.id),due=ls.reduce((s,r)=>s+amount(r),0);
   const paid=payments.filter(r=>r.cda_id===c.id).reduce((s,r)=>s+amount(r),0);
   return {...c,due,paid,overdue:ls.filter(r=>r.details.due_date&&r.details.due_date<new Date().toLocaleDateString("sv-SE",{timeZone:"Africa/Lagos"})).reduce((s,r)=>s+Math.max(0,amount(r)-payments.filter(p=>p.details.levy_id===r.id).reduce((v,p)=>v+amount(p),0)),0)};
  });
  return {total,received,expense,balance:Math.max(0,total-received),byCda,pending:records.filter(r=>r.status==="pending").length,
   projects:records.filter(r=>r.kind==="project"&&r.status==="approved").length,
   complaints:records.filter(r=>r.kind==="complaint"&&r.status==="active").length,
   meetings:records.filter(r=>r.kind==="meeting"&&r.status==="active"&&r.details.date>=new Date().toLocaleDateString("sv-SE",{timeZone:"Africa/Lagos"})).length};
 },[records,cdas]);
 const visibleKinds=Object.keys(modules).filter(k=>canRead(role,k));
 const list=records.filter(r=>section==="approvals"?r.status==="pending":section==="compliance"?r.kind==="levy"&&r.status==="approved":section==="receipts"?r.kind==="payment"&&r.status==="approved":r.kind===section)
 .filter(r=>(filter==="all"||r.status===filter)&&(!query||(r.title+" "+JSON.stringify(r.details)).toLowerCase().includes(query.toLowerCase())));
 function canReview(r){return r.status==="pending"&&r.created_by!==uid&&(financeKinds.includes(r.kind)?["admin","chairman","treasurer"].includes(role):["admin","chairman"].includes(role));}
 function own(r){return r.created_by===uid||role==="admin";}
 function reject(r){const note=window.prompt("Reason for returning this record");if(note?.trim())mutate("reject",r,{p_note:note.trim()});}
 function close(r){const note=window.prompt("Closure notes");if(note!==null)mutate("close",r,{p_note:note});}
 function progress(r){const v=window.prompt("Project progress (0–100)",String(r.details.progress||0));if(v===null)return;const n=Number(v);if(v.trim()===""||!Number.isFinite(n)||n<0||n>100){setError("Enter a number from 0 to 100.");return;}const note=window.prompt("Progress update","");if(note!==null)mutate("progress",r,{p_details:{progress:n},p_note:note});}
 function sendLink(r){
  const d=r.details,body=encodeURIComponent(d.body||"");
  if(d.channel==="WhatsApp"){const phone=(d.recipient||"").replace(/\D/g,"");return "https://wa.me/"+phone+"?text="+body;}
  return "mailto:"+encodeURIComponent(d.recipient||"")+"?subject="+encodeURIComponent(r.title)+"&body="+body;
 }
 function field(k,label,t){
  const value=form.details[k]??(t==="priority"?"Normal":t==="channel"?"WhatsApp":t==="method"?"Bank transfer":"");
  const change=v=>setForm(f=>({...f,details:{...f.details,[k]:v}}));
  let options=choices[t];
  if(t==="levy")options=records.filter(r=>r.kind==="levy"&&r.status==="approved"&&r.cda_id===form.cda).map(r=>[r.id,r.title+" · "+money(amount(r))]);
  if(t==="project")options=records.filter(r=>r.kind==="project"&&r.status==="approved").map(r=>[r.id,r.title]);
  if(t==="discussion")options=records.filter(r=>r.kind==="discussion"&&r.status==="active").map(r=>[r.id,r.title]);
  return <label key={k}>{label}{options?<select required={t!=="project"} value={value} onChange={e=>change(e.target.value)}><option value="">Select</option>{options.map(o=>{const [v,n]=Array.isArray(o)?o:[o,o];return <option key={v} value={v}>{n}</option>})}</select>
  :t==="text"?<textarea value={value} onChange={e=>change(e.target.value)} rows={3}/>
  :<input type={t==="number"||t==="percent"?"number":t||"text"} min={t==="number"?0.01:t==="percent"?0:undefined} max={t==="percent"?100:undefined} step={t==="number"?"0.01":t==="percent"?"1":undefined} required={t==="number"||t==="percent"} value={value} onChange={e=>change(e.target.value)}/>}</label>
 }
 if(loading&&!group)return <main className="cw"><p>Loading CDC workspace…</p></main>;
 if(!group)return <main className="cw"><h1>RegalCommunity Hub</h1><p>{error||"No CDC workspace membership is assigned to your account. Ask your administrator to provision access."}</p><a href="/login">Return to sign in</a></main>;
 const nav=[["dashboard","Dashboard"],["directory","CDA management"],...(["admin","chairman","secretary"].includes(role)?[["executives","Executive management"]]:[]),...(role==="admin"?[["members","Access management"]]:[]),["legacy","Existing records"],...(canRead(role,"payment")?[["reports","Financial reports"]]:[]),...visibleKinds.map(k=>[k,modules[k].label]),["approvals","Approvals"],...(canRead(role,"payment")?[["compliance","Compliance"]]:[]),...(["admin","chairman","secretary"].includes(role)?[["audit","Audit history"]]:[])];
 const kind=modules[section],title=nav.find(n=>n[0]===section)?.[1]||"Dashboard";
 return <div className="cw">
  <button className="cw-menu" onClick={()=>setMenu(!menu)} aria-expanded={menu}>☰ {menu?"Close menu":"Menu"}</button>
  <aside className={menu?"cw-side open":"cw-side"}>
   <div className="cw-brand"><b>R</b><div>RegalCommunity<small>CDC Workspace</small></div></div>
   <nav>{nav.map(([k,n])=><button key={k} className={section===k?"selected":""} onClick={()=>navigate(k)}>{n}{k==="approvals"&&stats.pending>0&&<span>{stats.pending}</span>}</button>)}</nav>
   <small className="cw-host">Hostinger · CDC</small>
  </aside>
  <main className="cw-main">
   <header><div><small>REGALCOMMUNITY HUB / CDC</small><h1>{title}</h1></div><div className="cw-profile">{roles[role]}<button onClick={async()=>{await db.auth.signOut();window.location.replace("/login");}}>Sign out</button></div></header>
   {groups.length>1&&<label>CDC workspace<select value={cdc} onChange={e=>{setCdc(e.target.value);navigate("dashboard");}}>{groups.map(g=><option key={g.cdc_id} value={g.cdc_id}>{g.name}</option>)}</select></label>}
   {error&&<p className="cw-error" role="alert">{error}</p>}{message&&<p className="cw-success" role="status">{message}</p>}
   {loading?<p>Loading records…</p>:section==="dashboard"?<>
    <section className="cw-hero"><small>COMMUNITY ADMINISTRATION</small><h2>{group.name}</h2><p>Manage your affiliated communities, projects and executive work.</p></section>
    <div className="cw-stats">
     {[["Affiliated CDAs",cdas.length],["Pending approvals",stats.pending],["Active projects",stats.projects],["Open complaints",stats.complaints],["Upcoming meetings",stats.meetings],...(canRead(role,"payment")?[["Levies collected",money(stats.received)],["Outstanding",money(stats.balance)],["Approved expenses",money(stats.expense)]]:[])].map(([n,v])=><article key={n}><small>{n}</small><strong>{v}</strong></article>)}
    </div>
    {canRead(role,"payment")&&<section className="cw-panel"><h2>CDA performance</h2><p>Approved collections against approved levies.</p>{stats.byCda.length?stats.byCda.slice().sort((a,b)=>(b.due?b.paid/b.due:0)-(a.due?a.paid/a.due:0)).map(c=><div className="cw-bar" key={c.id}><b>{c.name}</b><div><i style={{width:(c.due?Math.min(100,c.paid/c.due*100):0)+"%"}}/></div><small>{c.due?Math.round(c.paid/c.due*100)+"% collected":"No approved levies"}</small></div>):<p>No affiliated CDAs.</p>}</section>}
    <section className="cw-panel"><h2>Quick actions</h2><div className="cw-actions">{[["approvals","Review approvals"],...visibleKinds.filter(k=>writeKinds[role]?.includes(k)&&k!=="reply").map(k=>[k,"Open "+modules[k].label])].map(([k,n])=><button key={k} onClick={()=>navigate(k)}>{n}</button>)}</div></section>
    <section className="cw-panel"><h2>Recent workspace activity</h2>{records.slice(0,6).map(r=><div className="cw-row" key={r.id}><b>{r.title}</b><small>{modules[r.kind]?.label} · {statuses[r.status]}</small></div>)}{!records.length&&<p>No workspace records yet. Existing records remain in the original dashboard.</p>}</section>
   </>:["directory","executives","members"].includes(section)?<Directory key={section+cdc} db={db} cdc={cdc} role={role} section={section} cdas={cdas} refresh={refresh}/>
   :section==="legacy"?<Legacy key={cdc} db={db} cdc={cdc}/>
   :section==="reports"?<section className="cw-panel"><h2>Financial reports</h2><p>Approved workspace records only. Existing records remain in the original dashboard.</p>
    {stats.byCda.map(c=><div className="cw-row" key={c.id}><b>{c.name}</b><small>Levies {money(c.due)} · Received {money(c.paid)} · Outstanding {money(c.due-c.paid)}</small></div>)}
    <button onClick={()=>exportCsv(stats.byCda)}>Export CSV for Excel</button></section>
   :section==="audit"?<section className="cw-panel"><h2>Latest 100 changes</h2>{audit.map(a=><div className="cw-row" key={a.id}><b>{a.action} · {a.snapshot?.title}</b><small>{new Date(a.created_at).toLocaleString("en-NG",{timeZone:"Africa/Lagos"})} · {a.actor}</small></div>)}{!audit.length&&<p>No audit entries yet.</p>}</section>
   :section==="compliance"?<section className="cw-panel"><h2>Levy compliance</h2>{stats.byCda.map(c=><div className="cw-row" key={c.id}><b>{c.name}</b><small>Outstanding {money(c.due-c.paid)} · Overdue {money(c.overdue)}</small>{c.overdue>0&&writeKinds[role]?.includes("notification")&&<button onClick={()=>{navigate("notification");openForm("notification",null,{body:"Reminder: "+c.name+" has an overdue levy balance of "+money(c.overdue)+". Please contact the CDC financial secretary."});}}>Prepare reminder</button>}</div>)}</section>
   :<>
    <section className="cw-panel">
     <div className="cw-toolbar"><div><h2>{title}</h2><p>{section==="approvals"?"Review submitted records. A second officer must approve financial and document requests.":"Workspace records and workflow."}</p></div>
     {kind&&writeKinds[role]?.includes(section)&&<button className="cw-primary" onClick={()=>openForm(section)}>+ Add record</button>}</div>
     {form&&<form className="cw-form" onSubmit={save}>
      <h3>{form.id?"Revise":"New"} {modules[form.kind].label}</h3>
      <label>Title<input required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
      <label>CDA {["levy","payment"].includes(form.kind)?"(required)":"(optional)"}<select required={["levy","payment"].includes(form.kind)} value={form.cda} onChange={e=>setForm({...form,cda:e.target.value,details:{...form.details,levy_id:""}})}><option value="">CDC-wide</option>{cdas.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      {modules[form.kind].fields.map(f=>field(...f))}
      <div className="cw-actions"><button className="cw-primary" disabled={busy}>Save draft</button><button type="button" onClick={()=>setForm(null)}>Cancel</button></div>
     </form>}
     <div className="cw-filters"><input placeholder="Search records" value={query} onChange={e=>setQuery(e.target.value)}/><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
     {list.map(r=><article className="cw-record" key={r.id}>
      <div className="cw-toolbar"><h3>{r.title}</h3><span className={"cw-badge "+r.status}>{statuses[r.status]}</span></div>
      <small>{modules[r.kind]?.label} · {cdas.find(c=>c.id===r.cda_id)?.name||"CDC-wide"}</small>
      <dl>{modules[r.kind]?.fields.filter(([k])=>r.details[k]!==undefined&&r.details[k]!=="").map(([k,l,t])=><div key={k}><dt>{l}</dt><dd>{t==="number"?money(r.details[k]):t==="levy"?records.find(x=>x.id===r.details[k])?.title||r.details[k]:t==="project"?records.find(x=>x.id===r.details[k])?.title||r.details[k]:t==="discussion"?records.find(x=>x.id===r.details[k])?.title||r.details[k]:String(r.details[k])}</dd></div>)}</dl>
      {r.kind==="project"&&<><div className="cw-progress"><i style={{width:(Number(r.details.progress)||0)+"%"}}/></div><small>Approved expenditure {money(records.filter(x=>x.kind==="expense"&&x.status==="approved"&&x.details.project_id===r.id).reduce((s,x)=>s+amount(x),0))}</small></>}
      {r.review_note&&<p>Review / closure note · {r.review_note}</p>}
      <div className="cw-actions">
       {["draft","rejected"].includes(r.status)&&own(r)&&writeKinds[role]?.includes(r.kind)&&<><button onClick={()=>openForm(r.kind,r)}>Revise</button><button disabled={busy} onClick={()=>mutate("submit",r)}>Submit</button></>}
       {r.kind==="document"&&["draft","rejected"].includes(r.status)&&own(r)&&writeKinds[role]?.includes("document")&&<label className="cw-upload">Attach file<input type="file" disabled={busy} onChange={e=>upload(r,e.target.files?.[0])}/></label>}
       {r.kind==="document"&&r.details.file_path&&<button onClick={()=>download(r)}>Download file</button>}
       {canReview(r)&&<><button className="cw-primary" disabled={busy} onClick={()=>mutate("approve",r)}>Approve</button><button disabled={busy} onClick={()=>reject(r)}>Return</button></>}
       {r.kind==="project"&&r.status==="approved"&&["admin","chairman","secretary"].includes(role)&&<button onClick={()=>progress(r)}>Update progress</button>}
       {["project","complaint","meeting"].includes(r.kind)&&["active","approved"].includes(r.status)&&["admin","chairman","secretary"].includes(role)&&<button onClick={()=>close(r)}>Close</button>}
       {r.kind==="discussion"&&r.status==="active"&&writeKinds[role]?.includes("reply")&&<button onClick={()=>openForm("reply",null,{discussion_id:r.id})}>Reply</button>}
       {r.kind==="notification"&&r.status==="active"&&writeKinds[role]?.includes("notification")&&<><a href={sendLink(r)} target="_blank" rel="noopener noreferrer">Open {r.details.channel}</a><button onClick={()=>mutate("sent",r)}>Mark sent</button></>}
      </div>
     </article>)}
     {!list.length&&<p>No matching records.</p>}
    </section>
    {form?.kind==="reply"&&section==="discussion"&&null}
    {section==="discussion"&&form?.kind==="reply"&&<p>Use the reply form above to save your response.</p>}
    {section==="meeting"&&<section className="cw-panel"><h2>Meeting schedule</h2>{records.filter(r=>r.kind==="meeting"&&r.status==="active").sort((a,b)=>(a.details.date||"").localeCompare(b.details.date||"")).map(r=><div className="cw-row" key={r.id}><b>{r.title}</b><small>{r.details.date} · {r.details.time} · {r.details.venue}</small></div>)}</section>}
    {section==="payment"&&<section className="cw-panel"><h2>Approved receipts</h2>{records.filter(r=>r.kind==="payment"&&r.status==="approved").map(r=><div className="cw-row" key={r.id}><b>{r.title} · {money(amount(r))}</b><button onClick={()=>printReceipt(r,group,cdas)}>Print receipt</button></div>)}</section>}
   </>}
   <footer>RegalCommunity Hub · Regal Premium Company Limited</footer>
  </main>
 </div>;
}
function printReceipt(r,group,cdas){
 const win=window.open("","_blank");if(!win)return;
 const doc=win.document;doc.title="CDC payment receipt";
 const add=(tag,s)=>{const el=doc.createElement(tag);el.textContent=s;doc.body.appendChild(el)};
 add("h1",group.name+" — Payment receipt");add("p","Receipt ID: "+r.id);
 add("p","CDA: "+(cdas.find(c=>c.id===r.cda_id)?.name||""));
 add("p",r.title+" · "+money(amount(r)));add("p","Date: "+(r.details.date||""));
 add("p","Reference: "+(r.details.reference||""));add("p","Approved by: "+(r.reviewed_by||""));
 win.focus();win.print();
}

function Legacy({db,cdc}){
 const [rows,setRows]=useState(null),[error,setError]=useState(""),[kind,setKind]=useState("all");
 useEffect(()=>{db.rpc("cdc_ws_legacy",{p_cdc:cdc}).then(r=>{if(r.error)setError(r.error.message);else setRows(r.data||[]);});},[cdc]);
 return <section className="cw-panel"><h2>Existing CDC records</h2><p>Read-only view of the original CDC data. These records are excluded from the new workspace totals.</p>
 {error&&<p className="cw-error">{error}</p>}
 <select value={kind} onChange={e=>setKind(e.target.value)}><option value="all">All types</option>{[...new Set((rows||[]).map(r=>r.kind))].map(k=><option key={k}>{k}</option>)}</select>
 {rows?.filter(r=>kind==="all"||r.kind===kind).map((r,i)=><div className="cw-row" key={r.kind+(r.record.id||i)}><b>{r.record.title||r.record.full_name||r.kind}</b><small>{r.kind}</small>
 <dl>{Object.entries(r.record).filter(([k,v])=>!["id","cdc_id","cda_id","author_id","created_by","file_path"].includes(k)&&v!==null&&v!=="").map(([k,v])=><div key={k}><dt>{k.replaceAll("_"," ")}</dt><dd>{typeof v==="object"?JSON.stringify(v):String(v)}</dd></div>)}</dl></div>)}
 {!rows&&!error&&<p>Loading…</p>}{rows&&!rows.length&&<p>No existing records available.</p>}</section>;
}
function exportCsv(rows){
 const cell=v=>{let s=String(v??"");if(/^\s*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const content=[["CDA","Approved levies (NGN)","Received (NGN)","Outstanding (NGN)","Overdue (NGN)"],...rows.map(c=>[c.name,c.due.toFixed(2),c.paid.toFixed(2),(c.due-c.paid).toFixed(2),c.overdue.toFixed(2)])].map(r=>r.map(cell).join(",")).join("\r\n");
 const url=URL.createObjectURL(new Blob(["\uFEFF"+content],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="cdc-financial-report.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
