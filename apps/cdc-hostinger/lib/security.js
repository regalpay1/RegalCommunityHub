import {randomBytes,scrypt as derive,timingSafeEqual,createHash,randomUUID} from "node:crypto";
import {promisify} from "node:util";
import {ensure,rows,transaction} from "./db";
import {SETUP_HASH} from "./bootstrap-hash";
const scrypt=promisify(derive);
export const hash=v=>createHash("sha256").update(String(v)).digest("hex");
export function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y);}
export function fail(message,status=400){const e=Error(message);e.status=status;throw e;}
export function emailValue(v){const s=String(v||"").trim().toLowerCase();if(s.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))fail("Enter a valid email.");return s;}
export async function passwordHash(p){if(typeof p!=="string"||p.length<12||p.length>128)fail("Use a password of 12–128 characters.");const salt=randomBytes(16).toString("hex");return salt+":"+Buffer.from(await scrypt(p,salt,64)).toString("hex");}
async function verify(p,stored){if(typeof p!=="string"||p.length>128||!stored)return false;const [salt,key]=stored.split(":");return equal(Buffer.from(await scrypt(p,salt,64)).toString("hex"),key);}
export async function session(cookie){
 if(!cookie||cookie.length!==43)return null;
 const db=await ensure();const [u]=await rows(db,"select u.id,u.email,u.name,u.must_change from rc_sessions s join rc_users u on u.id=s.user_id where s.token_hash=? and s.expires_at>utc_timestamp()",[hash(cookie)]);return u||null;
}
export async function newSession(user){
 const token=randomBytes(32).toString("base64url"),db=await ensure();
 await rows(db,"insert into rc_sessions(token_hash,user_id,expires_at) values(?,?,date_add(utc_timestamp(),interval 12 hour))",[hash(token),user]);return token;
}
export async function logout(cookie){if(cookie)await rows(await ensure(),"delete from rc_sessions where token_hash=?",[hash(cookie)]);}
export async function login(email,password,ip){
 email=emailValue(email);const db=await ensure(),key=hash("login:"+email+":"+ip);
 const [attempt]=await rows(db,"select failures,window_start from rc_attempts where key_hash=? and window_start>date_sub(utc_timestamp(),interval 15 minute)",[key]);
 if(attempt?.failures>=8)fail("Too many attempts. Try again in 15 minutes.",429);
 const [u]=await rows(db,"select * from rc_users where email=?",[email]);
 const valid=await verify(password,u?.password_hash||"00000000000000000000000000000000:"+("0".repeat(128)));
 if(!u||!valid){
  await rows(db,`insert into rc_attempts(key_hash,failures,window_start) values(?,1,utc_timestamp()) on duplicate key update failures=if(window_start<date_sub(utc_timestamp(),interval 15 minute),1,failures+1),window_start=if(window_start<date_sub(utc_timestamp(),interval 15 minute),utc_timestamp(),window_start)`,[key]);
  fail("Invalid email or password.",401);
 }
 await rows(db,"delete from rc_attempts where key_hash=?",[key]);return newSession(u.id);
}
export async function setup({email,password,token,name}){
 if(!equal(hash(token||""),SETUP_HASH))fail("Invalid setup code.",403);
 email=emailValue(email);name=String(name||"").trim();if(!name||name.length>200)fail("Enter the CDC name.");
 const password_hash=await passwordHash(password),user=randomUUID(),cdc=randomUUID();
 await transaction(async c=>{
  // Serialize first-account creation across application instances.
  const [lock]=await rows(c,"select get_lock('rc_cdc_bootstrap',10) as locked");
  if(lock.locked!==1)fail("Setup is busy.",503);
  try{
   const [n]=await rows(c,"select count(*) as n from rc_users");if(Number(n.n)!==0)fail("Setup has already been completed.",409);
   await rows(c,"insert into rc_users(id,email,password_hash,name) values(?,?,?,?)",[user,email,password_hash,"CDC Administrator"]);
   await rows(c,"insert into rc_cdcs(id,name) values(?,?)",[cdc,name]);
   await rows(c,"insert into rc_members(cdc_id,user_id,role) values(?,?,'admin')",[cdc,user]);
   await rows(c,"insert into rc_audit(cdc_id,actor,action,snapshot) values(?,?,'setup',?)",[cdc,user,JSON.stringify({title:name})]);
   // Commit before releasing the connection-scoped lock.
   await c.commit();
  }finally{await rows(c,"select release_lock('rc_cdc_bootstrap')");}
 });
 return newSession(user);
}
export async function role(db,cdc,user){
 const [r]=await rows(db,"select role from rc_members where cdc_id=? and user_id=?",[cdc,user]);return r?.role||null;
}
export async function changePassword(user,oldPassword,newPassword){
 const db=await ensure(),[u]=await rows(db,"select password_hash from rc_users where id=?",[user]);
 if(!u||!await verify(oldPassword,u.password_hash))fail("Current password is incorrect.",401);
 const hashed=await passwordHash(newPassword);
 await transaction(async c=>{
  await rows(c,"update rc_users set password_hash=?,must_change=false where id=?",[hashed,user]);
  await rows(c,"delete from rc_sessions where user_id=?",[user]);
 });
 return newSession(user);
}
