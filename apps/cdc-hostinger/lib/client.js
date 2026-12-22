// Browser adapter for the CDC's own authenticated API.
async function request(path,body,form=false){
 try{
  const res=await fetch("/api/"+path,{method:"POST",credentials:"same-origin",headers:form?undefined:{"Content-Type":"application/json"},body:form?body:JSON.stringify(body||{}),cache:"no-store"});
  const data=await res.json();return res.ok?data:{data:null,error:{message:data.error?.message||data.error||"Request failed"}};
 }catch{return {data:null,error:{message:"Unable to connect. Please try again."}};}
}
export function createClient(){
 return {
  auth:{getUser:()=>request("session"),signOut:()=>request("logout")},
  rpc:(name,args)=>request("rpc",{name,args}),
  from(table){
   const q={table,filters:{},order:[],start:0,end:499};
   const chain={
    select(){return chain},eq(k,v){q.filters[k]=v;return chain},
    order(k,opts={}){q.order.push([k,opts.ascending!==false]);return chain},
    limit(n){q.end=n-1;return chain},range(a,b){q.start=a;q.end=b;return chain},
    then(resolve,reject){return request("query",q).then(resolve,reject)}
   };return chain;
  },
  storage:{from(){return {
   upload(path,file){const f=new FormData();f.set("path",path);f.set("file",file);return request("upload",f,true)},
   createSignedUrl(path){return Promise.resolve({data:{signedUrl:"/api/file?path="+encodeURIComponent(path)},error:null})}
  }}}
 };
}
