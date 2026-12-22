import {randomUUID} from "node:crypto";
import {ensure,rows,transaction} from "./db";
import {role,fail,emailValue,passwordHash} from "./security";
const roles=["admin","chairman","secretary","treasurer","financial_secretary","pro","executive"];
const kinds=["project","document","complaint","levy","payment","expense","meeting","notice","discussion","reply","notification"];
const allowed={
 project:["chairman","secretary"],document:["secretary"],complaint:["chairman","secretary"],
 levy:["treasurer","financial_secretary"],payment:["treasurer","financial_secretary"],expense:["treasurer","financial_secretary"],
 meeting:["secretary"],notice:["pro","secretary","financial_secretary"],notification:["pro","secretary","financial_secretary"],
 discussion:roles,reply:roles
};
const canWrite=(r,k)=>kinds.includes(k)&&(r==="admin"||allowed[k]?.includes(r));
const canRead=(r,k)=>!!r&&(!["payment","expense","notification"].includes(k)||["admin","chairman","treasurer","financial_secretary","secretary","pro"].includes(r));
function str(v,max=200){const s=String(v??"").trim();if(s.length>max)fail("Text is too long.");return s;}
function parse(r){if(!r)return r;const v={...r};for(const k of ["details","snapshot"])if(typeof v[k]==="string")v[k]=JSON.parse(v[k]);for(const k of ["created_at","updated_at"])if(v[k])v[k]=String(v[k]).replace(" ","T")+"Z";return v;}
async function membership(db,cdc,uid){const r=await role(db,cdc,uid);if(!r)fail("Workspace membership required.",403);return r;}
async function log(db,cdc,uid,action,r){await rows(db,"insert into rc_audit(cdc_id,record_id,actor,action,snapshot) values(?,?,?,?,?)",[cdc,r.id||null,uid,action,JSON.stringify(r)]);}
export async function rpc(uid,name,a={}){
 const db=await ensure(),cdc=a.p_cdc;
 if(name==="cdc_ws_workspaces")return rows(db,"select c.id cdc_id,c.name,m.role from rc_members m join rc_cdcs c on c.id=m.cdc_id where m.user_id=? order by c.name",[uid]);
 const r=await membership(db,cdc,uid);
 if(name==="cdc_ws_cdas")return rows(db,"select id,name,address from rc_cdas where cdc_id=? order by name",[cdc]);
 if(name==="cdc_ws_legacy"){
  if(!["admin","chairman","secretary"].includes(r))return [];
  const ex=await rows(db,"select * from rc_executives where cdc_id=?",[cdc]);
  return ex.map(record=>({kind:"executive",record}));
 }
 if(name==="cdc_ws_members"){
  if(r!=="admin")fail("Administrator permission required.",403);
  return rows(db,"select u.id user_id,u.email,m.role from rc_members m join rc_users u on u.id=m.user_id where m.cdc_id=? order by u.email",[cdc]);
 }
 if(name==="cdc_ws_set_member"){
  if(r!=="admin"||a.p_user===uid)fail("Cannot change your own access.",403);
  if(a.p_role&&!roles.includes(a.p_role))fail("Invalid role.");
  return transaction(async c=>{
   if(a.p_role)await rows(c,"insert into rc_members(cdc_id,user_id,role) values(?,?,?) on duplicate key update role=values(role)",[cdc,a.p_user,a.p_role]);
   else await rows(c,"delete from rc_members where cdc_id=? and user_id=?",[cdc,a.p_user]);
   await log(c,cdc,uid,"membership",{title:a.p_user,role:a.p_role});return true;
  });
 }
 if(name==="cdc_ws_create_member"){
  if(r!=="admin")fail("Administrator permission required.",403);
  const email=emailValue(a.email),name=str(a.name,150),newRole=a.role;
  if(!name||!roles.includes(newRole))fail("Name and role required.");
  const password_hash=await passwordHash(a.password),id=randomUUID();
  return transaction(async c=>{
   const [existing]=await rows(c,"select id from rc_users where email=?",[email]);if(existing)fail("Email already exists. Assign its user ID instead.");
   await rows(c,"insert into rc_users(id,email,password_hash,name,must_change) values(?,?,?,?,true)",[id,email,password_hash,name]);
   await rows(c,"insert into rc_members(cdc_id,user_id,role) values(?,?,?)",[cdc,id,newRole]);
   await log(c,cdc,uid,"member_created",{title:email,role:newRole});return id;
  });
 }
 if(name==="cdc_ws_directory"){
  if(!["admin","secretary"].includes(r))fail("Directory permission required.",403);
  const v=a.p_values||{},id=a.p_id||randomUUID(),kind=a.p_kind;
  return transaction(async c=>{
   if(kind==="cda"){
    const n=str(v.name);if(!n)fail("CDA name required.");
    if(a.p_id){const [old]=await rows(c,"select id from rc_cdas where id=? and cdc_id=? for update",[id,cdc]);if(!old)fail("CDA not found.");await rows(c,"update rc_cdas set name=?,address=? where id=? and cdc_id=?",[n,str(v.address,1000),id,cdc]);}
    else await rows(c,"insert into rc_cdas(id,cdc_id,name,address) values(?,?,?,?)",[id,cdc,n,str(v.address,1000)]);
   }else if(kind==="executive"){
    const n=str(v.full_name,150),p=str(v.position,100),start=v.tenure_start,end=v.tenure_end||null;
    if(!n||!p||!/^\d{4}-\d{2}-\d{2}$/.test(start||"")||(end&&end<start))fail("Check executive details and tenure.");
    const vals=[n,p,str(v.phone,50),v.email?emailValue(v.email):null,start,end];
    if(a.p_id){const [old]=await rows(c,"select id from rc_executives where id=? and cdc_id=? for update",[id,cdc]);if(!old)fail("Executive not found.");await rows(c,"update rc_executives set full_name=?,position=?,phone=?,email=?,tenure_start=?,tenure_end=? where id=? and cdc_id=?",[...vals,id,cdc]);}
    else await rows(c,"insert into rc_executives(full_name,position,phone,email,tenure_start,tenure_end,id,cdc_id) values(?,?,?,?,?,?,?,?)",[...vals,id,cdc]);
   }else fail("Invalid directory type.");
   await log(c,cdc,uid,"directory_"+kind,{id,title:v.name||v.full_name});return id;
  });
 }
 if(name!=="cdc_ws_mutate")fail("Unknown operation.");
 return transaction(async c=>{
  // Serialize approvals for a CDC, including concurrent payments against one levy.
  await rows(c,"select id from rc_cdcs where id=? for update",[cdc]);
  const action=a.p_action,k=a.p_kind,id=a.p_id||randomUUID();
  let record;
  if(["create","revise"].includes(action)){
   if(!canWrite(r,k))fail("Permission denied.",403);
   const title=str(a.p_title),d=a.p_details||{},cda=a.p_cda||null;
   if(!title||typeof d!=="object"||Array.isArray(d)||JSON.stringify(d).length>50000)fail("Invalid record.");
   if(cda){const [x]=await rows(c,"select id from rc_cdas where id=? and cdc_id=?",[cda,cdc]);if(!x)fail("CDA is outside this CDC.");}
   if(["levy","payment"].includes(k)&&!cda)fail("Select a CDA.");
   if(["project","levy","payment","expense"].includes(k)){
    const n=Number(d[k==="project"?"budget":"amount"]);
    if(!Number.isFinite(n)||n<=0||n>999999999999||Math.abs(n*100-Math.round(n*100))>0.001)fail("Enter a valid positive amount.");
   }
   if(k==="project"&&(!Number.isFinite(Number(d.progress||0))||Number(d.progress||0)<0||Number(d.progress||0)>100))fail("Invalid progress.");
   if(["notice","discussion","reply","notification"].includes(k)&&!str(d.body,10000))fail("Message required.");
   if(k==="notification"&&(!["WhatsApp","Email"].includes(d.channel)||!str(d.recipient)))fail("Channel and recipient required.");
   if(k==="meeting"&&!d.date)fail("Meeting date required.");
   if(k==="payment"){
    const [p]=await rows(c,"select id from rc_records where id=? and cdc_id=? and cda_id=? and kind='levy' and status='approved'",[d.levy_id||"",cdc,cda]);if(!p)fail("Select an approved levy for this CDA.");
   }
   if(k==="expense"&&d.project_id){const [p]=await rows(c,"select id from rc_records where id=? and cdc_id=? and kind='project' and status in ('approved','closed')",[d.project_id,cdc]);if(!p)fail("Select an approved project.");}
   if(k==="reply"){const [p]=await rows(c,"select id from rc_records where id=? and cdc_id=? and kind='discussion' and status='active'",[d.discussion_id||"",cdc]);if(!p)fail("Discussion not found.");}
   if(d.file_path){const [f]=await rows(c,"select path from rc_files where path=? and cdc_id=? and record_id=?",[d.file_path,cdc,id]);if(k!=="document"||!f)fail("Invalid attachment.");}
   if(action==="revise"){
    const [old]=await rows(c,"select * from rc_records where id=? and cdc_id=? for update",[id,cdc]);
    if(!old||old.kind!==k||!["draft","rejected"].includes(old.status)||(old.created_by!==uid&&r!=="admin"))fail("Cannot revise.",403);
    await rows(c,"update rc_records set title=?,cda_id=?,details=?,status='draft',reviewed_by=null,review_note=null where id=?",[title,cda,JSON.stringify(d),id]);
   }else await rows(c,"insert into rc_records(id,cdc_id,cda_id,kind,title,details,status,created_by) values(?,?,?,?,?,?,'draft',?)",[id,cdc,cda,k,title,JSON.stringify(d),uid]);
  }else{
   const [raw]=await rows(c,"select * from rc_records where id=? and cdc_id=? for update",[id,cdc]);
   record=parse(raw);if(!record)fail("Record not found.",404);
   let status=record.status,note=a.p_note?str(a.p_note,3000):null,reviewed=record.reviewed_by;
   if(action==="attach"){
    if(record.kind!=="document"||!canWrite(r,"document")||!["draft","rejected"].includes(status)||(record.created_by!==uid&&r!=="admin"))fail("Cannot attach.",403);
    const [f]=await rows(c,"select path from rc_files where path=? and cdc_id=? and record_id=?",[a.p_details?.file_path||"",cdc,id]);if(!f)fail("File not found.");
    record.details.file_path=f.path;
   }else if(action==="submit"){
    if(!["draft","rejected"].includes(status)||!canWrite(r,record.kind)||(record.created_by!==uid&&r!=="admin"))fail("Cannot submit.",403);
    status=["project","document","levy","payment","expense"].includes(record.kind)?"pending":"active";reviewed=null;note=null;
   }else if(["approve","reject"].includes(action)){
    if(status!=="pending"||record.created_by===uid)fail("A different reviewer is required.",403);
    const finance=["levy","payment","expense"].includes(record.kind);
    if(!(finance?["admin","chairman","treasurer"]:["admin","chairman"]).includes(r))fail("Approval permission required.",403);
    if(action==="reject"&&!note)fail("Rejection reason required.");
    if(action==="approve"&&record.kind==="payment"){
     const [lev]=await rows(c,"select details from rc_records where id=? and cdc_id=? and cda_id=? and kind='levy' and status='approved'",[record.details.levy_id,cdc,record.cda_id]);
     if(!lev)fail("Approved levy not found.");
     const [sum]=await rows(c,"select coalesce(sum(cast(json_unquote(json_extract(details,'$.amount')) as decimal(20,2))),0) paid from rc_records where cdc_id=? and kind='payment' and status='approved' and json_unquote(json_extract(details,'$.levy_id'))=?",[cdc,record.details.levy_id]);
     const ld=typeof lev.details==="string"?JSON.parse(lev.details):lev.details;
     if(Math.round(Number(sum.paid)*100)+Math.round(Number(record.details.amount)*100)>Math.round(Number(ld.amount)*100))fail("Payment exceeds levy balance.");
    }
    status=action==="approve"?"approved":"rejected";reviewed=uid;
   }else if(action==="progress"){
    const n=Number(a.p_details?.progress);
    if(record.kind!=="project"||status!=="approved"||!["admin","chairman","secretary"].includes(r)||!Number.isFinite(n)||n<0||n>100)fail("Cannot update progress.",403);
    record.details.progress=n;record.details.update=note||"";
   }else if(action==="close"){
    if(!["project","complaint","meeting"].includes(record.kind)||!["active","approved"].includes(status)||!["admin","chairman","secretary"].includes(r))fail("Cannot close.",403);status="closed";
   }else if(action==="sent"){
    if(record.kind!=="notification"||status!=="active"||!canWrite(r,"notification"))fail("Cannot mark sent.",403);status="sent";
   }else fail("Unknown action.");
   await rows(c,"update rc_records set details=?,status=?,reviewed_by=?,review_note=? where id=?",[JSON.stringify(record.details),status,reviewed||null,note,id]);
  }
  const [saved]=await rows(c,"select * from rc_records where id=? and cdc_id=?",[id,cdc]);
  await log(c,cdc,uid,action,parse(saved));return id;
 });
}
export async function query(uid,q){
 const db=await ensure(),cdc=q.filters?.cdc_id,r=await membership(db,cdc,uid);
 if(q.table==="cdc_workspace_audit"){
  if(!["admin","chairman","secretary"].includes(r))fail("Audit permission required.",403);
  const data=await rows(db,"select * from rc_audit where cdc_id=? order by id desc limit 100",[cdc]);return data.map(parse);
 }
 if(q.table!=="cdc_workspace_records")fail("Unknown table.");
 const visible=kinds.filter(k=>canRead(r,k)),start=Math.max(0,Math.min(100000,Number(q.start)||0)),limit=Math.max(1,Math.min(500,(Number(q.end)||499)-start+1));
 const data=await rows(db,`select * from rc_records where cdc_id=? and kind in (${visible.map(()=>"?").join(",")}) order by created_at desc,id desc limit ${limit} offset ${Math.floor(start)}`,[cdc,...visible]);
 return data.map(parse);
}
export async function upload(uid,path,file){
 const match=/^([0-9a-f-]{36})\/([0-9a-f-]{36})\/([a-zA-Z0-9._-]{1,150})$/.exec(path||"");if(!match||!file||file.size>10485760||file.size===0)fail("Invalid file or size.");
 const [,cdc,id,filename]=match,db=await ensure(),r=await membership(db,cdc,uid);
 const [rec]=await rows(db,"select * from rc_records where id=? and cdc_id=?",[id,cdc]);
 if(!rec||rec.kind!=="document"||!["draft","rejected"].includes(rec.status)||!canWrite(r,"document")||(rec.created_by!==uid&&r!=="admin"))fail("Cannot upload.",403);
 const content=Buffer.from(await file.arrayBuffer());
 await rows(db,"insert into rc_files(path,cdc_id,record_id,content,filename) values(?,?,?,?,?)",[path,cdc,id,content,filename]);return true;
}
export async function fileFor(uid,path){
 const db=await ensure(),[f]=await rows(db,"select * from rc_files where path=?",[path]);if(!f)fail("File not found.",404);
 await membership(db,f.cdc_id,uid);return f;
}
