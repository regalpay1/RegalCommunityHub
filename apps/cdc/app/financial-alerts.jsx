"use client";
import {useEffect,useState} from "react";
export default function Alerts({db,cdc,cdas}){
const [rows,setRows]=useState([]),[status,setStatus]=useState("Loading alerts…");
const ids=cdas.map(c=>c.id).join(",");
async function load(){try{if(!ids){setRows([]);setStatus("");return;}const r=await db.from("cdc_levies").select("id,cda_id,title,amount,paid,due_date").in("cda_id",ids.split(",")).order("due_date");if(r.error)throw r.error;const today=new Date(Date.now()+3600000).toISOString().slice(0,10);const next=new Date(Date.parse(today+"T00:00:00Z")+7*86400000).toISOString().slice(0,10);setRows(r.data.filter(x=>Number(x.amount)>Number(x.paid)&&x.due_date<=next).map(x=>({...x,overdue:x.due_date<today})));setStatus("");}catch(e){setStatus(e.message)}}
useEffect(()=>{load();const timer=setInterval(load,60000);return()=>clearInterval(timer)},[cdc,ids]);
return <article className="panel" id="alerts"><h3>Financial alerts</h3><p>Outstanding levies overdue or due within seven days (WAT). These alerts refresh while the application is open.</p><button onClick={load}>Refresh alerts</button><p role="status">{status}</p>{!status&&!rows.length&&<p>No upcoming or overdue outstanding levies.</p>}{rows.map(r=><div className="activity" key={r.id}><strong>{r.overdue?"Overdue":"Due soon"} — {cdas.find(c=>c.id===r.cda_id)?.name}</strong><small>{r.title} · Due {r.due_date}</small><p>{(Number(r.amount)-Number(r.paid)).toLocaleString("en-NG",{style:"currency",currency:"NGN"})} outstanding</p><a href="#dues">View levies</a></div>)}</article>
}