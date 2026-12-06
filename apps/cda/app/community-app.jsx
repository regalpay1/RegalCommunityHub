"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "../utils/supabase/client";

const ADMIN_NAV = [
  ["overview", "Overview", "⌂"],
  ["residents", "Residents", "♙"],
  ["leadership", "Executives", "♔"],
  ["dues", "Dues & receipts", "₦"],
  ["meetings", "Meetings", "▣"],
  ["announcements", "Announcements", "◉"],
  ["projects", "Projects", "◆"],
  ["gate", "Gate access", "⌁"],
  ["complaints", "Complaints", "▤"],
  ["forum", "Exco forum", "◌"],
  ["reports", "Reports", "▥"],
];
const RESIDENT_NAV = [
  ["overview", "Home", "⌂"],
  ["my-dues", "My dues", "₦"],
  ["announcements", "Updates", "◉"],
  ["projects", "Projects", "◆"],
  ["complaints", "My reports", "▤"],
  ["visitor", "Visitor access", "⌁"],
  ["profile", "My profile", "♙"],
];
const money = (value) => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 }).format(Number(value || 0));
const dateText = (value) => value ? new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—";
const stamp = (value) => value ? new Date(value).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";

function Field({ field, value, onChange }) {
  const common = { id: field.name, name: field.name, value: value ?? "", onChange: (e) => onChange(field.name, e.target.value), required: field.required, placeholder: field.placeholder || "" };
  return <label className="field"><span>{field.label}</span>
    {field.options ? <select {...common}><option value="">{field.placeholder || "Choose one"}</option>{field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
      : field.type === "textarea" ? <textarea {...common} rows={field.rows || 4} />
      : <input {...common} type={field.type || "text"} min={field.min} max={field.max} step={field.step} autoComplete={field.autoComplete || "off"} />}
  </label>;
}

function Dialog({ spec, onClose, onSave, saving }) {
  const [values, setValues] = useState(spec?.initial || {});
  const [error, setError] = useState("");
  if (!spec) return null;
  function change(name, value) { setValues((old) => ({ ...old, [name]: value })); }
  async function submit(event) {
    event.preventDefault();
    setError("");
    try { await onSave(spec, values); }
    catch (e) { setError(e.message || "Unable to save this record."); }
  }
  return <div className="dialog-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <form className="dialog" onSubmit={submit}>
      <div className="dialog-head"><div><span className="eyebrow">REGALCOMMUNITY HUB</span><h2>{spec.title}</h2></div><button type="button" className="icon-button" onClick={onClose} aria-label="Close">×</button></div>
      <div className="field-grid">{spec.fields.map((field) => <Field key={field.name} field={field} value={values[field.name]} onChange={change} />)}</div>
      {error && <p className="notice error">{error}</p>}
      <div className="dialog-actions"><button className="button secondary" type="button" onClick={onClose}>Cancel</button><button className="button primary" disabled={saving}>{saving ? "Saving…" : spec.submit || "Save"}</button></div>
    </form>
  </div>;
}

function Empty({ title, text, action, onAction }) {
  return <div className="empty-state"><span className="empty-mark">✦</span><h3>{title}</h3><p>{text}</p>{action && <button className="button primary" onClick={onAction}>{action}</button>}</div>;
}

function RecordCard({ title, meta, children, action }) {
  return <article className="record-card"><div className="record-top"><div><h3>{title || "Untitled"}</h3>{meta && <p>{meta}</p>}</div>{action}</div>{children}</article>;
}

export default function CommunityApp() {
  const [db] = useState(() => createClient());
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState("");
  const [cda, setCda] = useState(null);
  const [resident, setResident] = useState(null);
  const [view, setView] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState(null);
  const [data, setData] = useState({ residents: [], leaders: [], dues: [], payments: [], meetings: [], attendance: [], announcements: [], projects: [], complaints: [], forum: [], replies: [], visitorCodes: [] });
  const [gateCode, setGateCode] = useState("");
  const [gateResult, setGateResult] = useState(null);
  const [phone, setPhone] = useState("");
  const [receipt, setReceipt] = useState(null);

  function showView(next) {
    setView(next);
    if (typeof window !== "undefined") window.history.replaceState(null, "", next === "overview" ? "/" : "/#" + next);
  }

  async function loadData(cdaId, accessMode, person) {
    setRefreshing(true);
    const calls = accessMode === "admin" ? [
      ["residents", db.from("residents").select("*").eq("cda_id", cdaId).order("full_name")],
      ["leaders", db.from("cda_leadership").select("*").eq("cda_id", cdaId).order("position")],
      ["dues", db.from("cda_dues").select("*").eq("cda_id", cdaId).order("due_date", { ascending: false })],
      ["payments", db.from("cda_payment_records").select("*").eq("cda_id", cdaId).order("created_at", { ascending: false })],
      ["meetings", db.from("cda_meetings").select("*").eq("cda_id", cdaId).order("meeting_date", { ascending: false })],
      ["attendance", db.from("cda_attendance").select("*").eq("cda_id", cdaId)],
      ["announcements", db.from("cda_announcements").select("*").eq("cda_id", cdaId).order("created_at", { ascending: false })],
      ["projects", db.from("cda_projects").select("*").eq("cda_id", cdaId).order("created_at", { ascending: false })],
      ["complaints", db.from("cda_complaints").select("*").eq("cda_id", cdaId).order("created_at", { ascending: false })],
      ["forum", db.from("cda_forum").select("*").eq("cda_id", cdaId).order("created_at", { ascending: false })],
      ["replies", db.from("cda_forum_replies").select("*").eq("cda_id", cdaId).order("created_at")],
    ] : [
      ["dues", db.from("cda_dues").select("*").eq("cda_id", cdaId).eq("resident_id", person.id).order("due_date", { ascending: false })],
      ["payments", db.from("cda_payment_records").select("*").eq("cda_id", cdaId).order("created_at", { ascending: false })],
      ["meetings", db.from("cda_meetings").select("*").eq("cda_id", cdaId).eq("is_published", true).order("meeting_date")],
      ["announcements", db.from("cda_announcements").select("*").eq("cda_id", cdaId).order("created_at", { ascending: false })],
      ["projects", db.from("cda_projects").select("*").eq("cda_id", cdaId).order("created_at", { ascending: false })],
      ["complaints", db.from("cda_complaints").select("*").eq("cda_id", cdaId).eq("resident_id", person.id).order("created_at", { ascending: false })],
      ["visitorCodes", db.from("cda_visitor_codes").select("*").eq("cda_id", cdaId).eq("resident_id", person.id).order("created_at", { ascending: false })],
    ];
    const results = await Promise.all(calls.map(async ([key, query]) => [key, await query]));
    const next = { residents: [], leaders: [], dues: [], payments: [], meetings: [], attendance: [], announcements: [], projects: [], complaints: [], forum: [], replies: [], visitorCodes: [] };
    let firstError = "";
    for (const [key, result] of results) {
      if (result.error) { if (!firstError) firstError = result.error.message; }
      else next[key] = result.data || [];
    }
    setData(next);
    if (firstError) setMessage(firstError);
    setRefreshing(false);
  }

  useEffect(() => {
    let alive = true;
    async function start() {
      setLoading(true);
      const { data: authData, error: authError } = await db.auth.getUser();
      if (!alive) return;
      if (authError || !authData.user) { window.location.replace("/login"); return; }
      setUser(authData.user);
      const memberships = await db.from("memberships").select("cda_id,role").eq("user_id", authData.user.id).not("cda_id", "is", null);
      const own = memberships.data || [];
      const adminMembership = own.find((item) => item.cda_id && item.role === "cda_admin");
      if (adminMembership) {
        const community = await db.from("cdas").select("id,name,address").eq("id", adminMembership.cda_id).maybeSingle();
        if (!alive) return;
        if (community.error || !community.data) { setMessage("We could not load this community. Ask your platform administrator to check your access."); setLoading(false); return; }
        setMode("admin"); setCda(community.data);
        await loadData(community.data.id, "admin", null);
      } else {
        const { data: linkData } = await db.rpc("cda_claim_resident_account");
        const linked = await db.from("residents").select("*").eq("user_id", authData.user.id).maybeSingle();
        if (!alive) return;
        if (linked.error || !linked.data) {
          setMessage(linkData === "ambiguous" ? "More than one resident record uses this email. Contact your CDA administrator to correct the duplicate." : "This account is not linked to a resident record yet. Ask your CDA administrator to register your email, then sign in again after confirming your email address.");
          setLoading(false); return;
        }
        const community = await db.from("cdas").select("id,name,address").eq("id", linked.data.cda_id).maybeSingle();
        if (!alive) return;
        setMode("resident"); setResident(linked.data); setPhone(linked.data.phone || "");
        setCda(community.data || { id: linked.data.cda_id, name: "Your community" });
        await loadData(linked.data.cda_id, "resident", linked.data);
      }
      if (!alive) return;
      const hash = window.location.hash.replace("#", "");
      if (hash) setView(hash);
      setLoading(false);
    }
    start().catch((e) => { if (alive) { setMessage(e.message || "Unable to load your account."); setLoading(false); } });
    return () => { alive = false; };
  }, [db]);

  useEffect(() => {
    const onHash = () => { const next = window.location.hash.replace("#", "") || "overview"; setView(next); };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const nav = mode === "resident" ? RESIDENT_NAV : ADMIN_NAV;
  const totalBilled = data.dues.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalPaid = data.payments.filter((item) => item.verification_status === "verified").reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const outstanding = Math.max(totalBilled - totalPaid, 0);
  const pendingPayments = data.payments.filter((item) => item.verification_status === "pending");
  const filteredResidents = data.residents.filter((item) => [item.full_name, item.phone, item.email, item.house_number, item.street].some((value) => (value || "").toLowerCase().includes(search.toLowerCase())));
  const birthdays = data.residents.filter((item) => {
    if (!item.date_of_birth) return false;
    const d = new Date(item.date_of_birth + "T00:00:00");
    const now = new Date();
    return d.getMonth() === now.getMonth() && d.getDate() >= now.getDate() && d.getDate() <= now.getDate() + 7;
  });
  const paymentsByDue = useMemo(() => {
    const result = {};
    for (const payment of data.payments) result[payment.due_id] = (result[payment.due_id] || 0) + (payment.verification_status === "verified" ? Number(payment.amount || 0) : 0);
    return result;
  }, [data.payments]);

  function openForm(kind, record) {
    const specs = {
      resident: { title: record ? "Edit resident" : "Add resident", submit: record ? "Save changes" : "Add resident", initial: record || {}, fields: [
        { name: "full_name", label: "Full name", required: true }, { name: "phone", label: "Phone number", type: "tel" }, { name: "email", label: "Email address", type: "email" },
        { name: "house_number", label: "House number" }, { name: "street", label: "Street or zone" }, { name: "date_of_birth", label: "Date of birth", type: "date" },
        { name: "gender", label: "Gender", options: [{value:"",label:"Not specified"},{value:"Male",label:"Male"},{value:"Female",label:"Female"}] },
        { name: "occupancy_status", label: "Resident status", options: ["Landlord","Tenant","Other resident","Inactive"].map((x)=>({value:x,label:x})) },
      ] },
      leader: { title: record ? "Edit executive" : "Add executive", submit: record ? "Save changes" : "Add executive", initial: record || {}, fields: [
        { name: "full_name", label: "Full name", required: true }, { name: "position", label: "Position", required: true }, { name: "phone", label: "Phone number", type: "tel" },
        { name: "tenure_start", label: "Term starts", type: "date", required: true }, { name: "tenure_end", label: "Term ends", type: "date" },
      ] },
      charge: { title: "Create dues or levy", submit: "Create charge", initial: { resident_id: "", title: "", amount: "", due_date: "" }, fields: [
        { name: "title", label: "Charge name", placeholder: "e.g. Monthly security dues", required: true },
        { name: "resident_id", label: "Apply to", options: [{value:"",label:"All active residents"}, ...data.residents.filter((r)=>r.occupancy_status !== "Inactive").map((r)=>({value:r.id,label:r.full_name+" · "+(r.house_number||"No house")}))] },
        { name: "amount", label: "Amount (₦)", type: "number", min: "1", step: "1", required: true }, { name: "due_date", label: "Due date", type: "date", required: true },
      ] },
      payment: { title: "Record payment", submit: "Record payment", initial: { amount: "", reference: "", payment_method: "cash" }, fields: [
        { name: "amount", label: "Amount received (₦)", type: "number", min: "1", step: "1", required: true }, { name: "reference", label: "Receipt or transfer reference", required: true },
        { name: "payment_method", label: "Payment method", options: [{value:"cash",label:"Cash"},{value:"bank_transfer",label:"Bank transfer"},{value:"other",label:"Other"}] },
      ] },
      transfer: { title: "Submit bank transfer", submit: "Send for verification", initial: { amount: "", reference: "", submission_note: "" }, fields: [
        { name: "amount", label: "Amount transferred (₦)", type: "number", min: "1", step: "1", required: true }, { name: "reference", label: "Bank transfer reference", required: true },
        { name: "submission_note", label: "Note for the CDA treasurer", type: "textarea" },
      ] },
      meeting: { title: record ? "Edit meeting" : "Schedule a meeting", submit: record ? "Save changes" : "Schedule meeting", initial: record ? { ...record, meeting_date: record.meeting_date ? new Date(record.meeting_date).toISOString().slice(0,16) : "" } : { title: "", meeting_date: "", venue: "", is_published: "false" }, fields: [
        { name: "title", label: "Meeting title", required: true }, { name: "meeting_date", label: "Date and time", type: "datetime-local", required: true },
        { name: "venue", label: "Venue or online details" }, { name: "is_published", label: "Visible to residents", options: [{value:"false",label:"Keep private"} ,{value:"true",label:"Publish to residents"}] },
        { name: "minutes", label: "Minutes", type: "textarea" }, { name: "resolutions", label: "Resolutions and actions", type: "textarea" },
      ] },
      announcement: { title: "New announcement", submit: "Publish announcement", initial: {}, fields: [{ name: "title", label: "Headline", required: true }, { name: "body", label: "Message", type: "textarea", required: true }] },
      project: { title: record ? "Edit community project" : "Add community project", submit: record ? "Save changes" : "Save project", initial: record || { status: "Planned", budget: "0", expenditure: "0", progress: "0" }, fields: [
        { name: "title", label: "Project name", required: true }, { name: "description", label: "Description", type: "textarea" },
        { name: "budget", label: "Approved budget (₦)", type: "number", min: "0", step: "1" }, { name: "expenditure", label: "Amount spent (₦)", type: "number", min: "0", step: "1" },
        { name: "progress", label: "Completion (%)", type: "number", min: "0", max: "100", step: "1" },
        { name: "start_date", label: "Start date", type: "date" }, { name: "end_date", label: "Expected completion", type: "date" },
        { name: "status", label: "Status", options: ["Planned","In progress","Completed"].map((x)=>({value:x,label:x})) },
      ] },
      attendance: { title: "Record meeting attendance", submit: "Add attendee", initial: { meeting_id: record?.id || "", attendee: "" }, fields: [
        { name: "meeting_id", label: "Meeting", required: true, options: data.meetings.map((m)=>({value:m.id,label:m.title+" · "+dateText(m.meeting_date)})) },
        { name: "attendee", label: "Attendee name", required: true },
      ] },
      complaint: { title: "Report a community issue", submit: "Submit report", initial: {}, fields: [{ name: "title", label: "Issue title", required: true }, { name: "body", label: "Details", type: "textarea", required: true }] },
      post: { title: "Start an Exco discussion", submit: "Post discussion", initial: {}, fields: [{ name: "title", label: "Topic", required: true }, { name: "body", label: "Message", type: "textarea", required: true }] },
      reply: { title: "Reply to discussion", submit: "Post reply", initial: {}, fields: [{ name: "body", label: "Reply", type: "textarea", required: true }] },
    };
    setDialog({ ...specs[kind], kind, record: record || null, parent: record?.id || null });
  }

  async function saveForm(spec, values) {
    if (!cda?.id) throw new Error("Your community is not selected.");
    setSaving(true); setMessage("");
    try {
      let result;
      const clean = { ...values };
      if (spec.kind === "resident") {
        delete clean.id; delete clean.cda_id; delete clean.user_id; delete clean.created_at;
        result = spec.record ? await db.from("residents").update(clean).eq("id", spec.record.id).eq("cda_id", cda.id) : await db.from("residents").insert({ ...clean, cda_id: cda.id });
      } else if (spec.kind === "leader") {
        delete clean.id; delete clean.cda_id; delete clean.user_id; delete clean.created_at; delete clean.is_current;
        result = spec.record ? await db.from("cda_leadership").update(clean).eq("id", spec.record.id).eq("cda_id", cda.id) : await db.from("cda_leadership").insert({ ...clean, cda_id: cda.id, is_current: true });
      } else if (spec.kind === "charge") {
        const selected = values.resident_id ? data.residents.filter((r) => r.id === values.resident_id) : data.residents.filter((r) => r.occupancy_status !== "Inactive");
        if (!selected.length) throw new Error("Add at least one resident before creating a charge.");
        result = await db.from("cda_dues").insert(selected.map((r) => ({ cda_id: cda.id, resident_id: r.id, title: values.title.trim(), amount: Number(values.amount), due_date: values.due_date })));
      } else if (spec.kind === "payment") {
        result = await db.rpc("cda_record_admin_payment", { p_due_id: spec.record.id, p_amount: Number(values.amount), p_reference: values.reference.trim(), p_method: values.payment_method });
      } else if (spec.kind === "transfer") {
        result = await db.rpc("cda_submit_transfer", { p_due_id: spec.record.id, p_amount: Number(values.amount), p_reference: values.reference.trim(), p_note: values.submission_note || null });
      } else if (spec.kind === "meeting") {
        const payload = { title: values.title.trim(), meeting_date: new Date(values.meeting_date).toISOString(), venue: values.venue || null, minutes: values.minutes || null, resolutions: values.resolutions || null, is_published: values.is_published === "true" };
        result = spec.record ? await db.from("cda_meetings").update(payload).eq("id", spec.record.id).eq("cda_id", cda.id) : await db.from("cda_meetings").insert({ ...payload, cda_id: cda.id });
      } else if (spec.kind === "attendance") {
        result = await db.from("cda_attendance").insert({ cda_id: cda.id, meeting_id: values.meeting_id, attendee: values.attendee.trim() });
      } else if (spec.kind === "announcement") {
        result = await db.from("cda_announcements").insert({ cda_id: cda.id, title: values.title.trim(), body: values.body.trim() });
      } else if (spec.kind === "project") {
        const payload = { title: values.title.trim(), description: values.description || null, status: values.status || "Planned", budget: Number(values.budget || 0), expenditure: Number(values.expenditure || 0), progress: Math.min(100, Math.max(0, Number(values.progress || 0))), start_date: values.start_date || null, end_date: values.end_date || null };
        result = spec.record ? await db.from("cda_projects").update(payload).eq("id", spec.record.id).eq("cda_id", cda.id) : await db.from("cda_projects").insert({ ...payload, cda_id: cda.id });
      } else if (spec.kind === "complaint") {
        result = await db.from("cda_complaints").insert({ cda_id: cda.id, resident_id: resident?.id, title: values.title.trim(), body: values.body.trim() });
      } else if (spec.kind === "post") {
        result = await db.from("cda_forum").insert({ cda_id: cda.id, title: values.title.trim(), body: values.body.trim(), author_id: user.id });
      } else if (spec.kind === "reply") {
        result = await db.from("cda_forum_replies").insert({ cda_id: cda.id, post_id: spec.parent, body: values.body.trim(), author_id: user.id });
      }
      if (result?.error) throw result.error;
      setDialog(null);
      setMessage("Saved successfully.");
      await loadData(cda.id, mode, resident);
    } finally { setSaving(false); }
  }

  async function updateComplaint(record, status) {
    const { error } = await db.from("cda_complaints").update({ status }).eq("id", record.id).eq("cda_id", cda.id);
    if (error) setMessage(error.message); else { setMessage("Issue status updated."); await loadData(cda.id, mode, resident); }
  }
  async function reviewPayment(record, status) {
    const { error } = await db.rpc("cda_review_transfer", { p_payment_id: record.id, p_status: status });
    if (error) setMessage(error.message); else { setMessage(status === "verified" ? "Payment verified and receipt recorded." : "Transfer marked as not verified."); await loadData(cda.id, mode, resident); }
  }
  async function updatePhone(event) {
    event.preventDefault();
    const { error } = await db.rpc("cda_update_my_phone", { p_phone: phone || null });
    if (error) setMessage(error.message); else { setMessage("Phone number updated."); setResident((old) => ({ ...old, phone })); }
  }
  async function redeemCode(event) {
    event.preventDefault(); setGateResult(null);
    const { data: result, error } = await db.rpc("cda_redeem_visitor_code", { p_code: gateCode.trim() });
    if (error) setGateResult({ error: error.message });
    else setGateResult(result?.[0] || { error: "This code is invalid, expired or has already been used." });
  }
  function exportCsv() {
    const rows = [["Resident","Phone","Email","House","Street","Status"], ...data.residents.map((r)=>[r.full_name,r.phone,r.email,r.house_number,r.street,r.occupancy_status])];
    const csv = rows.map((row)=>row.map((x)=>'"'+String(x || "").replaceAll('"','""')+'"').join(",")).join("\r\n");
    const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], {type:"text/csv"})); link.download = "regalcommunity-residents.csv"; link.click(); URL.revokeObjectURL(link.href);
  }
  function printReceipt(payment) {
    const due = data.dues.find((item) => item.id === payment.due_id);
    const payer = mode === "resident" ? resident : data.residents.find((item) => item.id === due?.resident_id);
    setReceipt({ payment, due, payer });
    window.setTimeout(() => window.print(), 250);
  }
  async function signOut() { await db.auth.signOut(); window.location.replace("/login"); }

  if (loading) return <main className="loading-screen"><div className="loading-logo">R</div><p>Opening RegalCommunity Hub…</p></main>;
  if (!mode || !cda) return <main className="access-screen"><div className="access-card"><div className="brand-symbol">R</div><h1>RegalCommunity Hub</h1><p>{message || "Your account does not yet have access to a community."}</p><button className="button secondary" onClick={signOut}>Sign out</button></div></main>;

  function dueBalance(item) { return Math.max(Number(item.amount || 0) - (paymentsByDue[item.id] || 0), 0); }
  const navView = nav.find((item) => item[0] === view);
  const pageTitle = navView?.[1] || (mode === "resident" ? "Home" : "Overview");

  return <main className="app-shell">
    <aside className="side-panel">
      <a className="brand" href="/" onClick={() => showView("overview")}><span className="brand-symbol">R</span><span><strong>RegalCommunity</strong><small>Hub</small></span></a>
      <div className="community-switch"><span className="tiny-label">YOUR COMMUNITY</span><strong>{cda.name}</strong><small>{mode === "admin" ? "Community management" : "Resident account"}</small></div>
      <nav className="main-nav" aria-label="Main navigation">{nav.map(([id,label,icon])=><button key={id} onClick={()=>showView(id)} className={view === id ? "nav-link selected" : "nav-link"}><span className="nav-icon">{icon}</span>{label}</button>)}</nav>
      <div className="account-box"><div className="avatar">{(user?.email || "R").slice(0,1).toUpperCase()}</div><div className="account-text"><strong>{mode === "admin" ? "Community executive" : resident?.full_name}</strong><small>{mode === "admin" ? "Administrator" : "Resident"}</small></div><button className="icon-button logout" aria-label="Sign out" onClick={signOut}>↗</button></div>
    </aside>

    <section className="main-panel">
      <header className="topbar"><div className="topbar-title"><span className="eyebrow">{cda.name}</span><h1>{pageTitle}</h1></div><div className="topbar-actions"><span className="live-dot">Secure account</span><button className="mobile-signout" onClick={signOut}>Sign out</button></div></header>
      {message && <div className="notice" role="status">{message}<button className="notice-close" onClick={()=>setMessage("")} aria-label="Dismiss">×</button></div>}

      {view === "overview" && <section className="page-content">
        <div className="welcome-card"><div><span className="eyebrow">{mode === "admin" ? "COMMUNITY DASHBOARD" : "RESIDENT PORTAL"}</span><h2>{mode === "admin" ? "Welcome to your community" : "Good to see you, " + resident.full_name.split(" ")[0]}</h2><p>{mode === "admin" ? "Keep residents informed and community records up to date." : "Your community information, payments and updates in one place."}</p></div><div className="welcome-art"><span>R</span></div></div>
        <div className="metric-grid">
          <article className="metric-card"><span className="metric-icon blue">♙</span><span className="metric-label">{mode === "admin" ? "Residents" : "Current dues"}</span><strong>{mode === "admin" ? data.residents.length : money(data.dues.reduce((n,d)=>n+dueBalance(d),0))}</strong><small>{mode === "admin" ? "Registered households" : "Remaining balance"}</small></article>
          <article className="metric-card"><span className="metric-icon green">₦</span><span className="metric-label">{mode === "admin" ? "Outstanding dues" : "Payments received"}</span><strong>{mode === "admin" ? money(outstanding) : money(data.payments.filter((p)=>p.verification_status==="verified").reduce((n,p)=>n+Number(p.amount||0),0))}</strong><small>{mode === "admin" ? pendingPayments.length+" transfers awaiting review" : "Verified payments"}</small></article>
          <article className="metric-card"><span className="metric-icon amber">▣</span><span className="metric-label">Upcoming meetings</span><strong>{data.meetings.filter((m)=>new Date(m.meeting_date)>=new Date()).length}</strong><small>{mode === "resident" ? "Published to residents" : "Scheduled community meetings"}</small></article>
          <article className="metric-card"><span className="metric-icon purple">◆</span><span className="metric-label">{mode === "admin" ? "Active projects" : "Community updates"}</span><strong>{mode === "admin" ? data.projects.filter((p)=>p.status!=="Completed").length : data.announcements.length}</strong><small>{mode === "admin" ? "Work in progress" : "Announcements available"}</small></article>
        </div>
        <div className="content-columns">
          <section className="panel"><div className="section-head"><div><span className="eyebrow">WHAT'S HAPPENING</span><h2>Community updates</h2></div><button className="text-button" onClick={()=>showView("announcements")}>See all</button></div>
            {data.announcements.length ? data.announcements.slice(0,3).map((item)=><RecordCard key={item.id} title={item.title} meta={dateText(item.created_at)}><p>{item.body}</p></RecordCard>) : <Empty title="No announcements yet" text="Updates from your community will appear here." />}</section>
          <section className="panel"><div className="section-head"><div><span className="eyebrow">ON YOUR CALENDAR</span><h2>Next meetings</h2></div><button className="text-button" onClick={()=>showView("meetings")}>See all</button></div>
            {data.meetings.filter((m)=>new Date(m.meeting_date)>=new Date()).slice(0,3).map((item)=><RecordCard key={item.id} title={item.title} meta={stamp(item.meeting_date)}><p>{item.venue || "Venue to be announced"}</p></RecordCard>)}
            {!data.meetings.filter((m)=>new Date(m.meeting_date)>=new Date()).length && <Empty title="Nothing scheduled" text="New community meeting dates will show here." />}
          </section>
        </div>
        {mode === "admin" && <div className="content-columns">
          <section className="panel"><div className="section-head"><div><span className="eyebrow">NEEDS ATTENTION</span><h2>Transfer verification</h2></div><button className="text-button" onClick={()=>showView("dues")}>Review</button></div>{pendingPayments.slice(0,4).map((p)=><RecordCard key={p.id} title={p.reference} meta={money(p.amount)+" · "+dateText(p.payment_date)}><div className="action-row"><button className="button success" onClick={()=>reviewPayment(p,"verified")}>Verify</button><button className="button secondary" onClick={()=>reviewPayment(p,"rejected")}>Reject</button></div></RecordCard>)}{!pendingPayments.length&&<p className="muted">No transfers are waiting for review.</p>}</section>
          <section className="panel"><div className="section-head"><div><span className="eyebrow">UPCOMING</span><h2>Birthdays this week</h2></div></div>{birthdays.slice(0,5).map((r)=><div className="list-line" key={r.id}><span className="avatar soft">{r.full_name.slice(0,1)}</span><span><strong>{r.full_name}</strong><small>{dateText(r.date_of_birth)}</small></span></div>)}{!birthdays.length&&<p className="muted">No birthdays coming up this week.</p>}</section>
        </div>}
      </section>}

      {view === "residents" && mode === "admin" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">PEOPLE</span><h2>Residents and households</h2><p>Keep resident details accurate and easy to find.</p></div><button className="button primary" onClick={()=>openForm("resident")}>＋ Add resident</button></div><div className="toolbar"><input value={search} onChange={(e)=>setSearch(e.target.value)} placeholder="Search name, phone, street or house…" /><button className="button secondary" onClick={exportCsv}>Export CSV</button></div>
        {filteredResidents.length ? <div className="record-grid">{filteredResidents.map((r)=><RecordCard key={r.id} title={r.full_name} meta={(r.house_number||"No house number")+" · "+(r.street||"No street")} action={<button className="button small secondary" onClick={()=>openForm("resident",r)}>Edit</button>}><div className="detail-lines"><span>{r.phone||"No phone recorded"}</span><span>{r.email||"No email recorded"}</span><span>{r.occupancy_status||"Resident"}</span></div></RecordCard>)}</div> : <Empty title="No residents found" text={search ? "Try another search term." : "Add residents to start managing community households."} action={!search ? "Add the first resident" : null} onAction={()=>openForm("resident")} />}
      </section>}

      {view === "leadership" && mode === "admin" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">GOVERNANCE</span><h2>Community executives</h2><p>Manage the people serving the community and their terms.</p></div><button className="button primary" onClick={()=>openForm("leader")}>＋ Add executive</button></div>{data.leaders.length ? <div className="record-grid">{data.leaders.map((r)=><RecordCard key={r.id} title={r.full_name} meta={r.position} action={<button className="button small secondary" onClick={()=>openForm("leader",r)}>Edit</button>}><div className="detail-lines"><span>{r.phone||"No phone recorded"}</span><span>Term: {dateText(r.tenure_start)} – {dateText(r.tenure_end)}</span><span className={r.is_current ? "status-pill good" : "status-pill"}>{r.is_current ? "Current executive" : "Past executive"}</span></div></RecordCard>)}</div> : <Empty title="No executives listed" text="Add the current community leadership team." action="Add executive" onAction={()=>openForm("leader")} />}</section>}

      {view === "dues" && mode === "admin" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">FINANCE</span><h2>Dues, levies and receipts</h2><p>Track charges, payments and bank transfers awaiting confirmation.</p></div><button className="button primary" onClick={()=>openForm("charge")}>＋ Create charge</button></div><div className="finance-summary"><div><span>Total billed</span><strong>{money(totalBilled)}</strong></div><div><span>Verified payments</span><strong>{money(totalPaid)}</strong></div><div><span>Outstanding</span><strong>{money(outstanding)}</strong></div><div><span>Pending transfers</span><strong>{pendingPayments.length}</strong></div></div><h3 className="subheading">Outstanding resident charges</h3>
        {data.dues.filter((d)=>dueBalance(d)>0).length ? <div className="record-grid">{data.dues.filter((d)=>dueBalance(d)>0).map((d)=><RecordCard key={d.id} title={d.title} meta={data.residents.find((r)=>r.id===d.resident_id)?.full_name||"Resident"}><div className="detail-lines"><span>Due {dateText(d.due_date)}</span><strong>Balance {money(dueBalance(d))}</strong></div><button className="button small secondary" onClick={()=>openForm("payment",d)}>Record payment</button></RecordCard>)}</div> : <Empty title="All charges are settled" text="Outstanding resident balances will appear here." />}
        <h3 className="subheading">Transfer submissions</h3>{data.payments.length ? <div className="record-grid">{data.payments.map((p)=><RecordCard key={p.id} title={p.reference||"Payment"} meta={(data.residents.find((r)=>r.id===data.dues.find((d)=>d.id===p.due_id)?.resident_id)?.full_name||"Resident")+" · "+dateText(p.payment_date)} action={p.verification_status==="verified"?<button className="button small secondary" onClick={()=>printReceipt(p)}>Print receipt</button>:null}><div className="detail-lines"><strong>{money(p.amount)}</strong><span className={"status-pill "+(p.verification_status==="verified"?"good":p.verification_status==="rejected"?"bad":"pending")}>{p.verification_status||"verified"}</span><span>{p.payment_method||"manual"}</span></div>{p.verification_status==="pending"&&<div className="action-row"><button className="button success" onClick={()=>reviewPayment(p,"verified")}>Verify payment</button><button className="button secondary" onClick={()=>reviewPayment(p,"rejected")}>Reject</button></div>}</RecordCard>)}</div>:<p className="muted">No payments recorded yet.</p>}</section>}

      {view === "my-dues" && mode === "resident" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">MY ACCOUNT</span><h2>My dues and receipts</h2><p>Check your balances and send a transfer for verification.</p></div></div><div className="finance-summary two"><div><span>Amount due</span><strong>{money(data.dues.reduce((n,d)=>n+dueBalance(d),0))}</strong></div><div><span>Verified payments</span><strong>{money(data.payments.filter((p)=>p.verification_status==="verified").reduce((n,p)=>n+Number(p.amount||0),0))}</strong></div></div>{data.dues.length ? <div className="record-grid">{data.dues.map((d)=><RecordCard key={d.id} title={d.title} meta={"Due "+dateText(d.due_date)}><div className="detail-lines"><span>Charge {money(d.amount)}</span><strong>Balance {money(dueBalance(d))}</strong></div>{dueBalance(d)>0&&<button className="button primary small" onClick={()=>openForm("transfer",d)}>Submit transfer</button>}</RecordCard>)}</div>:<Empty title="No charges yet" text="New dues assigned to your household will appear here." />}{data.payments.length>0&&<><h3 className="subheading">Payment history</h3><div className="record-grid">{data.payments.map((p)=><RecordCard key={p.id} title={p.reference||"Payment"} meta={dateText(p.payment_date)} action={p.verification_status==="verified"?<button className="button small secondary" onClick={()=>printReceipt(p)}>Print receipt</button>:null}><div className="detail-lines"><strong>{money(p.amount)}</strong><span className={"status-pill "+(p.verification_status==="verified"?"good":p.verification_status==="rejected"?"bad":"pending")}>{p.verification_status||"verified"}</span></div></RecordCard>)}</div></>}</section>}

      {view === "meetings" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">COMMUNITY CALENDAR</span><h2>{mode==="resident"?"Published meetings":"Meetings and minutes"}</h2><p>{mode==="resident"?"See meeting dates shared with residents.":"Schedule meetings, record attendance and keep minutes together."}</p></div>{mode==="admin"&&<button className="button primary" onClick={()=>openForm("meeting")}>＋ Schedule meeting</button>}</div>{data.meetings.length ? <div className="record-grid">{data.meetings.map((m)=>{const attendees=data.attendance.filter((a)=>a.meeting_id===m.id);return <RecordCard key={m.id} title={m.title} meta={stamp(m.meeting_date)} action={mode==="admin"?<button className="button small secondary" onClick={()=>openForm("meeting",m)}>Edit</button>:null}><div className="detail-lines"><span>{m.venue||"Venue to be announced"}</span>{mode==="admin"&&<span className={"status-pill "+(m.is_published?"good":"")}>{m.is_published?"Visible to residents":"Private"}</span>}</div>{mode==="admin"&&<><p>{m.minutes||"Minutes have not been added."}</p><p>{m.resolutions||"No resolutions recorded."}</p><div className="attendance-block"><div className="attendance-head"><strong>Attendance · {attendees.length}</strong><button className="button small secondary" onClick={()=>openForm("attendance",m)}>Add attendee</button></div>{attendees.length?<div className="attendance-list">{attendees.map((a)=><span className="attendance-chip" key={a.id}>{a.attendee}</span>)}</div>:<small className="muted">No attendance recorded yet.</small>}</div></>}</RecordCard>})}</div>:<Empty title="No meetings to show" text="Scheduled and published meeting details will appear here." />}</section>}

      {view === "announcements" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">COMMUNITY NOTICEBOARD</span><h2>Announcements</h2><p>Community notices and important updates.</p></div>{mode==="admin"&&<button className="button primary" onClick={()=>openForm("announcement")}>＋ New announcement</button>}</div>{data.announcements.length?<div className="record-grid">{data.announcements.map((a)=><RecordCard key={a.id} title={a.title} meta={dateText(a.created_at)}><p className="announcement-body">{a.body}</p></RecordCard>)}</div>:<Empty title="Nothing posted yet" text="New community announcements will appear here." />}</section>}

      {view === "projects" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">COMMUNITY DEVELOPMENT</span><h2>Projects</h2><p>{mode==="admin"?"Track budgets and progress from planning through completion.":"See projects in your community and follow their progress."}</p></div>{mode==="admin"&&<button className="button primary" onClick={()=>openForm("project")}>＋ Add project</button>}</div>{data.projects.length?<div className="record-grid">{data.projects.map((p)=><RecordCard key={p.id} title={p.title} meta={dateText(p.created_at)} action={mode==="admin"?<button className="button small secondary" onClick={()=>openForm("project",p)}>Edit</button>:null}><p>{p.description||"No description added."}</p><span className={"status-pill "+(p.status==="Completed"?"good":p.status==="In progress"?"pending":"")}>{p.status}</span><div className="project-progress"><div><span>Progress</span><strong>{Number(p.progress||0)}%</strong></div><span className="progress-track"><i style={{width:Math.min(100,Math.max(0,Number(p.progress||0)))+"%"}} /></span></div><div className="detail-lines"><span>Budget {money(p.budget)} · Spent {money(p.expenditure)}</span><span>{p.start_date?dateText(p.start_date):"Start date not set"} – {p.end_date?dateText(p.end_date):"Completion date not set"}</span></div></RecordCard>)}</div>:<Empty title="No community projects yet" text={mode==="admin"?"Add a project so residents can follow its progress.":"Project updates shared by your community will appear here."} action={mode==="admin"?"Add project":null} onAction={()=>openForm("project")} />}</section>}

      {view === "complaints" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">FEEDBACK AND SUPPORT</span><h2>{mode==="admin"?"Complaints and incidents":"My reports"}</h2><p>{mode==="admin"?"Review community reports and update their status.":"Raise a concern and follow the response."}</p></div>{mode==="resident"&&<button className="button primary" onClick={()=>openForm("complaint")}>＋ Report an issue</button>}</div>{data.complaints.length?<div className="record-grid">{data.complaints.map((c)=><RecordCard key={c.id} title={c.title} meta={dateText(c.created_at)}><p>{c.body}</p>{mode==="admin"?<div className="status-actions"><label htmlFor={"status-"+c.id}>Status</label><select id={"status-"+c.id} value={c.status} onChange={(e)=>updateComplaint(c,e.target.value)}><option>Open</option><option>In progress</option><option>Resolved</option></select></div>:<span className={"status-pill "+(c.status==="Resolved"?"good":"pending")}>{c.status}</span>}</RecordCard>)}</div>:<Empty title={mode==="admin"?"No reports received":"No reports submitted"} text={mode==="admin"?"New resident reports will appear here.":"Send a report if you need help from your CDA."} action={mode==="resident"?"Report an issue":null} onAction={()=>openForm("complaint")} />}</section>}

      {view === "forum" && mode === "admin" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">EXECUTIVE WORKSPACE</span><h2>Exco forum</h2><p>Internal discussions for community executives.</p></div><button className="button primary" onClick={()=>openForm("post")}>＋ Start discussion</button></div>{data.forum.length?<div className="record-grid">{data.forum.map((post)=><RecordCard key={post.id} title={post.title} meta={"Posted "+stamp(post.created_at)}><p>{post.body}</p><div className="replies">{data.replies.filter((r)=>r.post_id===post.id).map((reply)=><div className="reply" key={reply.id}><p>{reply.body}</p><small>{stamp(reply.created_at)}</small></div>)}</div><button className="button small secondary" onClick={()=>openForm("reply",post)}>Reply</button></RecordCard>)}</div>:<Empty title="Start the first discussion" text="Use this private space for executive coordination and follow-up." action="Start discussion" onAction={()=>openForm("post")} />}</section>}

      {view === "visitor" && mode === "resident" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">GATE ACCESS</span><h2>Visitor access codes</h2><p>Generate a single-use code for a visitor. Codes expire after 24 hours.</p></div></div><section className="panel"><h3>Create a visitor code</h3><form onSubmit={async(e)=>{e.preventDefault();const visitor=new FormData(e.currentTarget).get("visitor");const result=await db.from("cda_visitor_codes").insert({cda_id:cda.id,resident_id:resident.id,visitor_name:String(visitor).trim()}).select("code,expires_at").single();if(result.error)setMessage(result.error.message);else {setGateResult({code:result.data.code,expires_at:result.data.expires_at});e.currentTarget.reset();await loadData(cda.id,"resident",resident);}}} className="inline-form"><label className="field"><span>Visitor's name</span><input name="visitor" required /></label><button className="button primary">Generate code</button></form>{gateResult?.code&&<div className="notice success">Code created · expires {stamp(gateResult.expires_at)}<div className="code-display">{gateResult.code}</div><button type="button" className="button small secondary" onClick={()=>navigator.clipboard?.writeText(gateResult.code)}>Copy code</button></div>}</section><h3 className="subheading">Your active codes</h3>{data.visitorCodes.filter((v)=>!v.redeemed_at&&new Date(v.expires_at)>new Date()).map((v)=><RecordCard key={v.id} title={v.visitor_name} meta={"Expires "+stamp(v.expires_at)}><div className="code-display">{v.code}</div><button className="button small secondary" onClick={()=>navigator.clipboard?.writeText(v.code)}>Copy code</button></RecordCard>)}</section>}

      {view === "gate" && mode === "admin" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">GATE ACCESS</span><h2>Verify a visitor code</h2><p>Enter a code provided by a resident. Valid codes are single-use and expire after 24 hours.</p></div></div><section className="panel"><form onSubmit={redeemCode} className="inline-form"><label className="field"><span>Visitor access code</span><input value={gateCode} onChange={(e)=>setGateCode(e.target.value)} placeholder="Paste the full code" required /></label><button className="button primary">Verify and redeem</button></form>{gateResult&&<div className={gateResult.error?"notice error":"notice success"}>{gateResult.error||("Access approved · "+gateResult.visitor_name+" · "+gateResult.resident_name+" · "+gateResult.community_name+" · expires "+stamp(gateResult.expires_at))}</div>}</section></section>}

      {view === "reports" && mode === "admin" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">ACCOUNTABILITY</span><h2>Community reports</h2><p>Download the current resident register and review summary figures.</p></div><button className="button primary" onClick={exportCsv}>Download resident list</button></div><div className="finance-summary"><div><span>Residents</span><strong>{data.residents.length}</strong></div><div><span>Current executives</span><strong>{data.leaders.filter((x)=>x.is_current).length}</strong></div><div><span>Outstanding dues</span><strong>{money(outstanding)}</strong></div><div><span>Open reports</span><strong>{data.complaints.filter((x)=>x.status!=="Resolved").length}</strong></div></div><section className="panel"><h3>Financial summary</h3><div className="report-row"><span>Total billed</span><strong>{money(totalBilled)}</strong></div><div className="report-row"><span>Verified payments</span><strong>{money(totalPaid)}</strong></div><div className="report-row"><span>Pending verification</span><strong>{money(pendingPayments.reduce((n,p)=>n+Number(p.amount||0),0))}</strong></div><div className="report-row"><span>Balance outstanding</span><strong>{money(outstanding)}</strong></div></section></section>}

      {view === "profile" && mode === "resident" && <section className="page-content"><div className="section-head page-heading"><div><span className="eyebrow">ACCOUNT DETAILS</span><h2>My profile</h2><p>Contact the CDA administrator to change your address or household record.</p></div></div><section className="panel profile-panel"><div className="profile-summary"><span className="avatar large">{resident.full_name.slice(0,1)}</span><div><h3>{resident.full_name}</h3><p>{resident.house_number||""} {resident.street||""}</p></div></div><form onSubmit={updatePhone} className="inline-form"><label className="field"><span>Phone number</span><input type="tel" value={phone} onChange={(e)=>setPhone(e.target.value)} /></label><button className="button primary">Save phone</button></form><div className="detail-lines"><span>Email: {resident.email||user.email}</span><span>Community: {cda.name}</span><span>Status: {resident.occupancy_status||"Resident"}</span></div></section></section>}

      <footer className="app-footer">RegalCommunity Hub <span>·</span> A product of RegalTech Solutions powered by Regal Premium Company Limited</footer>
    </section>
    <nav className="mobile-nav" aria-label="Mobile navigation">{nav.map(([id,label,icon])=><button key={id} onClick={()=>showView(id)} className={view===id?"active":""}><span>{icon}</span><small>{label}</small></button>)}</nav>
    {receipt&&<div className="receipt-print"><div className="receipt-sheet"><div className="receipt-logo">R</div><span className="eyebrow">PAYMENT RECEIPT</span><h1>RegalCommunity Hub</h1><p>{cda.name}</p><div className="receipt-divider" /><div className="receipt-row"><span>Receipt reference</span><strong>{receipt.payment.reference}</strong></div><div className="receipt-row"><span>Received from</span><strong>{receipt.payer?.full_name||"Resident"}</strong></div><div className="receipt-row"><span>For</span><strong>{receipt.due?.title||"Community payment"}</strong></div><div className="receipt-row"><span>Amount</span><strong>{money(receipt.payment.amount)}</strong></div><div className="receipt-row"><span>Payment date</span><strong>{dateText(receipt.payment.payment_date)}</strong></div><div className="receipt-row"><span>Method</span><strong>{receipt.payment.payment_method?.replace("_"," ")||"Other"}</strong></div><div className="receipt-row"><span>Verification</span><strong>Verified</strong></div><div className="receipt-divider" /><p className="receipt-thanks">Thank you. Keep this receipt for your records.</p><button className="button secondary no-print" onClick={()=>setReceipt(null)}>Close receipt</button></div></div>}
    <Dialog spec={dialog} onClose={()=>setDialog(null)} onSave={saveForm} saving={saving} />
  </main>;
}
