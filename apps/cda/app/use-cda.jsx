"use client";
import {useEffect,useState} from "react";
import {createClient} from "../utils/supabase/client";
export function useCda(){
 const [db]=useState(()=>createClient()),[cdas,setCdas]=useState([]),[selected,setSelected]=useState(""),[status,setStatus]=useState("Checking access…");
 useEffect(()=>{async function init(){const {data,error}=await db.auth.getUser();if(error||!data.user){location.replace("/login");return;}const m=await db.from("memberships").select("cda_id").eq("user_id",data.user.id).eq("role","cda_admin");if(m.error)throw m.error;const ids=m.data.map(x=>x.cda_id).filter(Boolean);if(!ids.length){setStatus("No CDA administrator membership assigned.");return;}const r=await db.from("cdas").select("id,name").in("id",ids).order("name");if(r.error)throw r.error;setCdas(r.data);setSelected(r.data[0]?.id||"");setStatus(r.data.length?"":"No accessible CDA.");}init().catch(e=>setStatus(e.message));},[db]);
 return {db,cdas,selected,setSelected,status};
}
export function CdaPicker({cdas,selected,setSelected}){return <label>Community <select value={selected} onChange={e=>setSelected(e.target.value)}>{cdas.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
