"use client";
import PushSettings from "./push-settings";
import Notifications from "./notifications";
import Alerts from "./financial-alerts";
import Phase4 from "./phase4-panel";
import CdaLeadership from "./cda-leadership";
import AdminPanel from "./admin-panel";
import ExecutivePanel from "./executive-panel";
import "./phase2.css";
import { useEffect, useState } from "react";
import { createClient } from "../utils/supabase/client";

export default function Home() {
  const [db] = useState(() => createClient());
  const [groups, setGroups] = useState([]);
  const [cdc, setCdc] = useState("");
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const sortedRows = [...rows].sort((a,b)=>a.name.localeCompare(b.name,"en",{sensitivity:"base",numeric:true}));
  const visibleRows = sortedRows.map((row,index)=>({row,number:index+1})).filter(({row})=>[row.name,row.address].some(v=>(v||"").toLowerCase().includes(search.trim().toLowerCase())));
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [show, setShow] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [nav, setNav] = useState(false);
  const [execCount, setExecCount] = useState(null);
  useEffect(() => {
    async function init() {
      const {data, error} = await db.auth.getUser();
      if (error || !data.user) { window.location.replace("/login"); return; }
      const membership = await db.from("memberships").select("cdc_id,role").eq("user_id",data.user.id).eq("role","cdc_admin");
      if (membership.error) throw membership.error;
      const ids = membership.data.map(m=>m.cdc_id).filter(Boolean);
      if (!ids.length) { const ex=await db.from("memberships").select("cdc_id").eq("user_id",data.user.id).eq("role","cdc_executive"); if(ex.error)throw ex.error; if(ex.data.some(m=>m.cdc_id)){window.location.replace("/forum");return;} setReady(true); setMessage("This portal is reserved for CDC administrators. Please use the CDA application."); return; }
      const result = await db.from("cdcs").select("id,name").in("id",ids).order("name");
      if (result.error) { setMessage(result.error.message); return; }
      setGroups(result.data); setCdc(result.data[0]?.id || ""); setReady(true);
      if (!result.data.length) setMessage("No CDC administrator membership assigned. Contact your administrator.");
    }
    init().catch(e => setMessage(e.message));
  }, [db]);
  async function refresh(id) {
    setLoaded(false); setRows([]);
    const result = await db.from("cdas").select("id,name,address").eq("cdc_id",id).order("name");
    if (result.error) { setMessage(result.error.message); return; }
    setRows(result.data); setLoaded(true);
  }
  useEffect(() => { if (cdc) refresh(cdc).catch(e => setMessage(e.message)); }, [cdc]);
  function openForm(row) { setEditing(row?.id || null); setName(row?.name || ""); setAddress(row?.address || ""); setShow(true); setMessage(""); }
  async function save(e) {
    e.preventDefault(); if (!cdc || !name.trim() || busy) return;
    setBusy(true); setMessage("");
    try {
      const values = {name:name.trim(), address:address.trim() || null};
      const result = editing ? await db.from("cdas").update(values).eq("id",editing).eq("cdc_id",cdc).select("id").single() : await db.from("cdas").insert({...values,cdc_id:cdc}).select("id").single();
      if (result.error) throw result.error;
      setShow(false); setMessage("CDA saved successfully."); await refresh(cdc);
    } catch(e) { setMessage(e.message); } finally { setBusy(false); }
  }
  async function logout() { const {error} = await db.auth.signOut(); if(error) setMessage(error.message); else window.location.replace("/login"); }

  const [adminStats,setAdminStats]=useState(null);
  const stats = [
    ["Registered CDAs", loaded ? String(rows.length) : "—", "Communities under administration"],
    ["Active Executives", execCount?.cdc === cdc ? String(execCount.count) : "—", "CDC leadership members"],
    ["Outstanding Levies", adminStats?.cdc===cdc ? adminStats.balance : "—", "Across affiliated CDAs"],
    ["Upcoming Meetings", adminStats?.cdc===cdc ? String(adminStats.meetings) : "—", "Scheduled engagements"],
  ];

  const menu = [
    "Dashboard",
    "CDA Management",
    "Executive Management",
    "Dues & Levies",
    "Meetings",
    "Announcements",
    "Projects",
    "Documents",
    "Reports",
    "Excos Platform",
    "Settings",
  ];

  if (!ready || !groups.length) return <main className="phase2"><article className="panel"><h2>CDC Administration</h2><p role="status">{message || "Checking administrator access…"}</p><a href="https://regalcommunity-2m4o686gl-regalpay.vercel.app">Open CDA portal</a><p><button onClick={logout}>Sign out</button></p></article></main>;
  return (
    <main className="dashboard phase2">
      <button className="mobile-nav" aria-expanded={nav} onClick={()=>setNav(!nav)}>☰ {nav ? "Close menu" : "Menu"}</button>
      <aside className={`sidebar ${nav ? "nav-open" : ""}`}>
        <div className="brand">
          <div className="brandmark">R</div>
          <div>
            <strong>RegalCommunity</strong>
            <small>Hub CDC</small>
          </div>
        </div>

        <p className="nav-label">ADMINISTRATION</p>
        {menu.map((item, index) => (
          <div className={`nav-item ${index === 0 ? "active" : ""}`} key={item}>
            <span>{["⌂","▦","♙","₦","▣","◉","◆","▤","▥","◌","⚙"][index]}</span>
            {index >= 1 && index <= 10 ? <a onClick={()=>setNav(false)} href={["", "#cda-management", "#executive-management", "#dues", "#meetings", "#announcements", "#projects", "#documents", "#reports", "#excos", "#settings"][index]} style={{color:"inherit"}}>{item}</a> : item}
          </div>
        ))}

        <div className="sidebar-footer">
          <div className="avatar">A</div>
          <div><strong>CDC Administrator</strong><small>Executive Account</small></div>
        </div>
      </aside>

      <section className="main">
        <header className="topbar">
          <div>
            <small>REGALCOMMUNITY HUB / CDC</small>
            <h1>CDC Dashboard</h1>
          </div>
          <button className="profile" onClick={logout}>Sign out</button>
        </header>

        <div className="welcome">
          <h2>Welcome to RegalCommunity Hub</h2>
          <p>Manage CDAs, leadership, community affairs and CDC administration from one place.</p>
        </div>

        <div className="panel">
          <label>CDC <select disabled={busy} value={cdc} onChange={e=>{setLoaded(false);setRows([]);setShow(false);setMessage("");setExecCount(null);setSearch("");setCdc(e.target.value);}}>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <p role="status">{message || (!ready ? "Checking administrator access…" : "")}</p>
        </div>
        <div className="stats">
          {stats.map(([title, value, note]) => (
            <article className="stat-card" key={title}>
              <span>{title}</span>
              <strong>{value}</strong>
              <small>{note}</small>
            </article>
          ))}
        </div>

        <div className="content-grid">
          <article className="panel">
            <h3>Administration Overview</h3>
            <p>Central administration for affiliated Community Development Associations.</p>
            <div className="quick-actions">
              <button disabled={!ready || !cdc || !loaded} onClick={() => openForm()}>+ Register CDA</button>
              <button onClick={()=>location.hash="meetings"}>+ Create Meeting</button>
              <button onClick={()=>location.hash="announcements"}>+ Send Circular</button>
              <button onClick={()=>location.hash="reports"}>View Reports</button>
            </div>
          </article>

          <article className="panel">
            <h3>Recent Activity</h3>
            <div className="activity">
              <strong>CDC Administration</strong>
              <small>Activity records will appear here.</small>
            </div>
            <div className="activity">
              <strong>Meetings & Resolutions</strong>
              <small>Track meetings, attendance and resolutions.</small>
            </div>
            <div className="activity">
              <strong>Financial Monitoring</strong>
              <small>Monitor CDA obligations and levy records.</small>
            </div>
          </article>
        </div>

        {cdc && loaded && <PushSettings db={db}/>}
        {cdc && loaded && <Notifications key={"notifications-"+cdc} db={db} cdc={cdc}/>}
        {cdc && loaded && <Alerts key={cdc} db={db} cdc={cdc} cdas={rows}/>}
        <article className="panel" id="cda-management">
          <h3>CDA Management</h3>
          <div className="cda-search"><label htmlFor="cda-search">Search registered CDAs</label><div><input id="cda-search" type="search" placeholder="Search by name or address" value={search} onChange={e=>setSearch(e.target.value)}/><button type="button" onClick={()=>document.getElementById("cda-search").focus()}>Search</button></div><small>{visibleRows.length} of {rows.length} registered CDAs</small></div>
          {show && <form onSubmit={save} style={{display:"grid",gap:12,maxWidth:480}}>
            <h4>{editing ? "Edit CDA" : "Register CDA"}</h4>
            <label>CDA name<input style={{display:"block",width:"100%",padding:10,boxSizing:"border-box"}} required value={name} onChange={e=>setName(e.target.value)} /></label>
            <label>Address<input style={{display:"block",width:"100%",padding:10,boxSizing:"border-box"}} value={address} onChange={e=>setAddress(e.target.value)} /></label>
            <button disabled={busy} type="submit">{busy ? "Saving…" : "Save CDA"}</button>
            <button disabled={busy} type="button" onClick={()=>setShow(false)}>Cancel</button>
          </form>}
          {loaded && !rows.length && <p>No registered CDAs yet.</p>}
          {loaded && rows.length>0 && !visibleRows.length && <p>No matching CDAs.</p>}
          {visibleRows.map(({row,number})=><div className="activity edit-top-right" key={row.id}><strong>{number}. {row.name}</strong><small>{row.address || "No address provided"}</small><button className="compact-edit" disabled={busy} onClick={()=>openForm(row)}>Edit</button></div>)}
          <p>Other dashboard metrics will become available when their modules are connected.</p>
        </article>
        {cdc && loaded && <CdaLeadership key={"leadership-"+cdc} db={db} cdas={rows}/>}
        <ExecutivePanel key={"executives-" + cdc} db={db} cdc={cdc} onCount={count=>setExecCount({cdc,count})} />
        {cdc && loaded && <AdminPanel key={cdc} db={db} cdc={cdc} cdas={rows} onStats={s=>setAdminStats({cdc,...s})}/> }
        {cdc && loaded && <Phase4 key={"phase4-"+cdc} db={db} cdc={cdc} cdas={rows}/> }
        <footer>RegalCommunity Hub CDC · Powered by Regal Premium Company Limited</footer>
      </section>
    </main>
  );
}
