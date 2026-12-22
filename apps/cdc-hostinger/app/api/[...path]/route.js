import {NextResponse} from "next/server";
import {ensure,rows} from "../../../lib/db";
import {session,newSession,logout,login,setup,changePassword,fail} from "../../../lib/security";
import {rpc,query,upload,fileFor} from "../../../lib/workspace";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const cookieName="rc_cdc_session";
function response(data,status=200){return NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});}
function withSession(data,token){
 const r=response(data);r.cookies.set(cookieName,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:43200});return r;
}
function originCheck(req){
 const origin=req.headers.get("origin"),host=req.headers.get("host");
 if(!origin||!host)fail("Invalid request origin.",403);
 let o;try{o=new URL(origin)}catch{fail("Invalid origin.",403)}
 if(o.host!==host)fail("Invalid request origin.",403);
}
function errorResponse(e){
 const status=e.status||500;
 if(status>=500)console.error("CDC API error",e.code||e.name);
 return response({error:{message:status>=500?"Service temporarily unavailable. Check database configuration.":e.message}},status);
}
async function current(req,allowChange=false){
 const u=await session(req.cookies.get(cookieName)?.value);
 if(!u)fail("Sign in required.",401);
 if(u.must_change&&!allowChange)fail("Change your password first.",403);
 return u;
}
export async function GET(req,{params}){
 try{
  const {path}=await params;
  if(path[0]==="status"){
   const [r]=await rows(await ensure(),"select count(*) n from rc_users");return response({setupRequired:Number(r.n)===0});
  }
  if(path[0]==="file"){
   const u=await current(req),f=await fileFor(u.id,req.nextUrl.searchParams.get("path"));
   return new Response(f.content,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":"attachment; filename=\""+f.filename.replace(/[^a-zA-Z0-9._-]/g,"_")+"\"","X-Content-Type-Options":"nosniff","Cache-Control":"no-store"}});
  }
  return response({error:{message:"Not found."}},404);
 }catch(e){return errorResponse(e);}
}
export async function POST(req,{params}){
 try{
  originCheck(req);
  const {path}=await params,op=path[0];
  if(op==="upload"){
   const u=await current(req),len=Number(req.headers.get("content-length")||0);
   if(len>11000000)fail("File too large.",413);
   const f=await req.formData();return response({data:await upload(u.id,f.get("path"),f.get("file")),error:null});
  }
  const len=Number(req.headers.get("content-length")||0);if(len>100000)fail("Request too large.",413);
  const body=await req.json();
  if(op==="setup")return withSession({data:true},await setup(body));
  if(op==="login"){
   const ip=(req.headers.get("x-forwarded-for")||"unknown").split(",")[0].trim().slice(0,100);
   return withSession({data:true},await login(body.email,body.password,ip));
  }
  if(op==="session"){
   const u=await session(req.cookies.get(cookieName)?.value);
   if(u?.must_change){return response({data:{user:u},error:null});}
   return response({data:{user:u},error:null});
  }
  if(op==="logout"){
   await logout(req.cookies.get(cookieName)?.value);const r=response({data:true,error:null});r.cookies.set(cookieName,"",{path:"/",maxAge:0});return r;
  }
  if(op==="password"){
   const u=await current(req,true);
   return withSession({data:true},await changePassword(u.id,body.oldPassword,body.newPassword));
  }
  const u=await current(req);
  if(op==="rpc")return response({data:await rpc(u.id,body.name,body.args),error:null});
  if(op==="query")return response({data:await query(u.id,body),error:null});
  return response({error:{message:"Not found."}},404);
 }catch(e){return errorResponse(e);}
}
