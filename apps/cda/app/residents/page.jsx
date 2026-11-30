"use client";

import { useState } from "react";

export default function Residents() {
  const [residents, setResidents] = useState([]);
  const [search, setSearch] = useState("");

  function register(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setResidents(prev => [...prev, {...data, id: crypto.randomUUID()}]);
    e.currentTarget.reset();
  }

  const fields = [
    ["name", "Full Name", "text"],
    ["phone", "Phone Number", "tel"],
    ["email", "Email Address", "email"],
    ["birthday", "Date of Birth", "date"],
    ["house", "House Number", "text"],
    ["street", "Street Name", "text"]
  ];

  return (
    <main style={{background:"#f1f5f9",minHeight:"100vh",fontFamily:"Arial",padding:20,color:"#0f172a"}}>
      <a href="/">Back to Dashboard</a>
      <h1>Residents Management</h1>
      <p>Register and manage community residents.</p>
      <p>Demo only. Records are temporary.</p>

      <form onSubmit={register} style={{background:"white",padding:20,borderRadius:12,display:"grid",gap:12}}>
        <h2>Register a Resident</h2>
        {fields.map(([name,label,type]) => (
          <label key={name}>
            {label}
            <input name={name} type={type} required={["name","house","street"].includes(name)} style={{display:"block",width:"100%",boxSizing:"border-box",padding:12,marginTop:5,border:"1px solid #cbd5e1",borderRadius:6}} />
          </label>
        ))}
        <label>Gender
          <select name="gender" style={{display:"block",padding:12,width:"100%"}}>
            <option>Not specified</option>
            <option>Male</option>
            <option>Female</option>
          </select>
        </label>
        <label>Occupancy Status
          <select name="status" style={{display:"block",padding:12,width:"100%"}}>
            <option>Landlord</option>
            <option>Tenant</option>
            <option>Other resident</option>
          </select>
        </label>
        <button style={{background:"#0f172a",color:"white",padding:15,border:0,borderRadius:8}}>
          Register Resident
        </button>
      </form>

      <h2>Registered Residents ({residents.length})</h2>
      <input placeholder="Search residents..." value={search} onChange={e=>setSearch(e.target.value)} style={{padding:12,width:"100%",boxSizing:"border-box"}} />
      {residents.filter(r=>[r.name,r.street,r.phone].some(v=>v.toLowerCase().includes(search.toLowerCase()))).map(r=>(
        <article key={r.id} style={{background:"white",padding:16,marginTop:12,borderRadius:10}}>
          <h3>{r.name}</h3>
          <p>{r.house} {r.street}</p>
          <p>{r.phone}</p>
          <p>{r.status}</p>
        </article>
      ))}
    </main>
  );
}
