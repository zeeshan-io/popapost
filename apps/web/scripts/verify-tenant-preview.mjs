// One local UI review, with future-only fixtures and no WhatsApp/worker access.
import {request as httpRequest} from "node:http";
import {spawn,spawnSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {mkdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {chromium} from "@playwright/test";
import {createClient} from "@supabase/supabase-js";
import {createServerClient} from "@supabase/ssr";
const app=fileURLToPath(new URL("..",import.meta.url)),repo=resolve(app,"../.."),origin="http://127.0.0.1:3040";
const status=process.platform==="win32"?spawnSync("cmd.exe",["/d","/s","/c","npx --yes supabase@2.122.1 status -o json"],{cwd:repo,encoding:"utf8",windowsHide:true}):spawnSync("npx",["--yes","supabase@2.122.1","status","-o","json"],{cwd:repo,encoding:"utf8"});
if(status.status!==0)throw new Error("Isolated local database unavailable.");
const local=JSON.parse(status.stdout),api=new URL(local.API_URL);
if(!["127.0.0.1","localhost"].includes(api.hostname)||api.port!=="55631")throw new Error("Refusing non-local preview review.");
const service=createClient(local.API_URL,local.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
// Generate a local sign-in session in memory. No password reset or email send.
const link=await service.auth.admin.generateLink({type:"magiclink",email:"popapost-test@example.com"});
if(link.error||!link.data.properties?.hashed_token)throw new Error("Local test account unavailable.");
const cookies=[];
const auth=createServerClient(local.API_URL,local.ANON_KEY,{cookies:{getAll:()=>cookies,setAll:items=>{for(const item of items){const i=cookies.findIndex(c=>c.name===item.name);if(i>=0)cookies[i]=item;else cookies.push(item);}}}});
const login=await auth.auth.verifyOtp({type:"magiclink",token_hash:link.data.properties.hashed_token});
if(login.error)throw new Error("Local preview sign-in failed.");
const org=await service.from("memberships").select("org_id").eq("user_id",login.data.user.id).eq("role","owner").single();
if(org.error)throw new Error("Expected local owner organization.");
// Temporary production-mode web server: no worker or provider configuration.
const port=3041,url=`http://127.0.0.1:${port}`;
const env={...process.env,NODE_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:local.API_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY:local.ANON_KEY,
 POPAPOST_TENANT_DOMAINS:JSON.stringify({"127.0.0.1":org.data.org_id,"localhost":"13000000-0000-4000-8000-000000009999"})};
delete env.SUPABASE_SECRET_KEY;delete env.SUPABASE_SERVICE_ROLE_KEY;delete env.WAHA_API_KEY;
const server=spawn(process.execPath,[resolve(app,"node_modules/next/dist/bin/next"),"start","--hostname","127.0.0.1","--port",String(port)],{cwd:app,env,stdio:"ignore",windowsHide:true});
const cookie=cookies.map(item=>`${item.name}=${item.value}`).join("; ");
function assert(value,label){if(!value)throw new Error(label);}
async function get(path,headers={}){
 return new Promise((resolveResponse,reject)=>{
  const request=httpRequest({hostname:"127.0.0.1",port,path,headers,timeout:15000},response=>{
   const chunks=[];response.on("data",chunk=>chunks.push(chunk));response.on("end",()=>resolveResponse(new Response(Buffer.concat(chunks),{status:response.statusCode,headers:Object.fromEntries(Object.entries(response.headers).filter(([,value])=>value!==undefined).map(([name,value])=>[name,Array.isArray(value)?value.join(", "):value]))})));
  });request.on("error",reject);request.on("timeout",()=>request.destroy(new Error("Local access request timed out.")));request.end();
 });
}
try {
 let ready=false;for(let i=0;i<30;i++){try{if((await get("/api/health")).ok){ready=true;break;}}catch{}await new Promise(done=>setTimeout(done,200));}
 assert(ready,"Temporary production server did not become ready.");
 const member=await get("/dashboard/content",{cookie});assert(member.status===200,"Member could not open bound workspace.");
 const wrong=await get("/dashboard/content",{host:`localhost:${port}`,cookie,"x-forwarded-host":`127.0.0.1:${port}`});assert(wrong.status===307&&new URL(wrong.headers.get("location"),url).pathname==="/access","Wrong workspace did not deny access.");
 const unknown=await get("/login",{host:"unlisted.popapost.com"});assert(unknown.status===403,"Unknown hostname did not fail closed.");
 const onboarding=await get("/onboarding",{cookie});assert(onboarding.status===307&&new URL(onboarding.headers.get("location"),url).pathname==="/access","Tenant onboarding was not invitation-only.");
 const item=await service.from("content_items").select("id").eq("org_id",org.data.org_id).not("image_path","is",null).limit(1).single();assert(!item.error,"Expected existing preview image.");
 const image=await get(`/api/content/${item.data.id}/image`,{cookie});assert(image.ok&&image.headers.get("content-type")==="image/jpeg"&&image.headers.get("cache-control").includes("no-store"),"Private image response failed.");assert((await image.arrayBuffer()).byteLength>0,"Empty image response.");
 const deniedImage=await get(`/api/content/${item.data.id}/image`,{host:`localhost:${port}`,cookie});assert(deniedImage.status===403,"Wrong workspace image request was allowed.");
 const anonymous=await get(`/api/content/${item.data.id}/image`);assert(!anonymous.ok,"Anonymous image request was allowed.");
 console.log("Production-mode hostname binding, membership, invitation-only onboarding and private images passed. No fixture data or WhatsApp requests.");
} finally {
 server.kill();await auth.auth.signOut({scope:"local"});
}
