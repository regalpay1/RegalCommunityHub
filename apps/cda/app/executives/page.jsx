"use client";
import {useEffect,useState} from "react";
import {createClient} from "../../utils/supabase/client";
import Leadership from "./leadership";
import "./executives.css";
export default function Executives(){
 const [db]=useState(()=>createClient()),[cdas,setCdas]=useState([]),[selected,setSelected]=useState(""),[message,setMessage]=useState("Checking access…");
 useEffect(()=>{async function init(){const {data,error}=await db.auth.getUser();if(error||!data.user){location.replace("/login");return;}const m=await db.from("memberships").select("cda_id").eq("user_id",data.user.id).eq("role","cda_admin");if(m.error)throw m.error;const ids=m.data.map(x=>x.cda_id).filter(Boolean);if(!ids.length){setMessage("No CDA administrator membership assigned.");return;}const r=await db.from("cdas").select("id,name").in("id",ids).order("name");if(r.error)throw r.error;setCdas(r.data);setSelected(r.data[0]?.id||"");setMessage(r.data.length?"":"No accessible CDA.");}init().catch(e=>setMessage(e.message));},[db]);
 return <main className="leadership-page"><a href="/">← Dashboard</a><h1>Executive Management</h1><p role="status">{message}</p>{cdas.length>0&&<><label>Your CDA<select value={selected} onChange={e=>setSelected(e.target.value)}>{cdas.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><Leadership key={selected} db={db} cdas={cdas.filter(c=>c.id===selected)}/></>}</main>;
}