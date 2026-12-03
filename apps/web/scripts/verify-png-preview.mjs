// One local UI review, with future-only fixtures and no WhatsApp/worker access.
import {spawnSync} from "node:child_process";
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
const title=`Preview PNG ${randomUUID().slice(0,8)}`;
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6WQAAAAASUVORK5CYII=","base64");
let browser,context,uploadedPath,page;
try {
 browser=await chromium.launch({headless:true});context=await browser.newContext();
 await context.addCookies(cookies.map(cookie=>({name:cookie.name,value:cookie.value,domain:"127.0.0.1",path:"/",secure:false,httpOnly:false,sameSite:"Lax"})));
 page=await context.newPage();page.setDefaultTimeout(30000);
 page.on("request",request=>{const url=new URL(request.url()),prefix="/storage/v1/object/upload/sign/post-media/";if(url.pathname.startsWith(prefix)&&url.pathname.endsWith("/image.png"))uploadedPath=decodeURIComponent(url.pathname.slice(prefix.length));});
 await page.goto(origin+"/dashboard/content/new");
 await page.getByLabel("Internal name",{exact:true}).fill(title);
 await page.getByLabel("WhatsApp message",{exact:true}).fill("Native PNG preview proof. No messages sent.");
 await page.getByLabel("Content poster",{exact:true}).setInputFiles({name:"preview.png",mimeType:"image/png",buffer:png});
 await page.getByRole("button",{name:"Save to library",exact:true}).click();
 await page.getByRole("heading",{name:"Content",exact:true}).waitFor();
 const item=await service.from("content_items").select("id,image_path,asset_post_id").eq("org_id",org.data.org_id).eq("title",title).single();
 if(item.error||!item.data.image_path?.endsWith("/image.png"))throw new Error("Native PNG save failed.");
 uploadedPath=item.data.image_path;
 const download=await service.storage.from("post-media").download(uploadedPath);
 if(download.error||!Buffer.from(await download.data.arrayBuffer()).equals(png)||download.data.type!=="image/png")throw new Error("PNG bytes/MIME were not preserved.");
 console.log("PNG browser upload, private storage and native MIME passed. No schedule or WhatsApp calls.");
} catch(error) {
 if(page){console.error("Visible upload feedback:",await page.getByRole("alert").allTextContents());await page.screenshot({path:resolve(repo,"../tmp/popapost-ui-review/png-failure.png"),fullPage:true});}
 throw error;
} finally {
 await context?.close();await browser?.close();await auth.auth.signOut({scope:"local"});
 const found=await service.from("content_items").select("id,asset_post_id,image_path").eq("org_id",org.data.org_id).eq("title",title).maybeSingle();
 if(found.data){
  const queued=await service.from("posts").select("id").eq("content_id",found.data.id);if(queued.error||queued.data.length)throw new Error("Unexpected schedule; PNG fixture preserved.");
  const removed=await service.from("content_items").delete().eq("id",found.data.id).eq("title",title);if(removed.error)throw new Error("PNG cleanup requires review.");
  uploadedPath=found.data.image_path;
 }
 if(uploadedPath){
  const path=uploadedPath.split("/");if(path.length!==3||path[0]!==org.data.org_id||path[2]!=="image.png")throw new Error("Unexpected fixture path.");
  const refs=await service.from("content_items").select("id").eq("image_path",uploadedPath);if(refs.error||refs.data.length)throw new Error("PNG asset still referenced.");
  const removed=await service.storage.from("post-media").remove([uploadedPath]);if(removed.error)throw new Error("PNG object cleanup requires review.");
  const draft=await service.from("posts").delete().eq("id",path[1]).eq("org_id",org.data.org_id).eq("created_by",login.data.user.id).eq("status","draft");if(draft.error)throw new Error("PNG draft cleanup requires review.");
 }
}
