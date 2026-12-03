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
const title=`Preview QA ${randomUUID().slice(0,8)}`;
const output=resolve(repo,"../tmp/popapost-ui-review");mkdirSync(output,{recursive:true});
const cancelOnly=process.argv.includes("--cancel-only"),readOnly=process.argv.includes("--read-only");
let fixtureId,phase="browser-start",browser,context,page;
const problems=[];
try{
 browser=await chromium.launch({headless:true});context=await browser.newContext({viewport:{width:1440,height:1000}});
 await context.addCookies(cookies.map(cookie=>({name:cookie.name,value:cookie.value,domain:"127.0.0.1",path:"/",secure:false,httpOnly:false,sameSite:"Lax"})));
 page=await context.newPage();page.setDefaultTimeout(25000);page.setDefaultNavigationTimeout(60000);
 page.on("pageerror",()=>problems.push("browser exception"));
 page.on("console",message=>{if(/Hydration failed|hydrated but/i.test(message.text()))problems.push("hydration mismatch");});
 if(readOnly){
  phase="read-only-library";await page.goto(origin+"/dashboard/content");await page.getByRole("heading",{name:"Content",exact:true}).waitFor();
  await page.waitForFunction(()=>Array.from(document.images).filter(image=>image.getClientRects().length>0).every(image=>image.complete&&image.naturalWidth>0)).catch(async error=>{
    console.error("Image diagnostics:",await page.evaluate(async()=>await Promise.all(Array.from(document.images).map(async image=>({sameOrigin:new URL(image.src).origin===location.origin,loaded:image.naturalWidth>0,status:(await fetch(image.src)).status})))));throw error;
  });
  await page.screenshot({path:resolve(output,"content-desktop.png"),fullPage:true});
  await page.goto(origin+"/dashboard/settings");await page.getByRole("heading",{name:"Appearance",exact:true}).waitFor();
  await page.screenshot({path:resolve(output,"appearance-desktop.png"),fullPage:true});
  await page.goto(origin+"/dashboard/schedule?view=week");await page.getByLabel("Weekly schedule",{exact:true}).waitFor();
  phase="read-only-mobile";await page.setViewportSize({width:390,height:844});await page.screenshot({path:resolve(output,"week-mobile.png"),fullPage:true});
  await page.goto(origin+"/dashboard/content");await page.getByRole("heading",{name:"Content",exact:true}).waitFor();
  await page.waitForFunction(()=>Array.from(document.images).filter(image=>image.getClientRects().length>0).every(image=>image.complete&&image.naturalWidth>0));
  await page.screenshot({path:resolve(output,"content-mobile.png"),fullPage:true});
  if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))throw new Error("Mobile library overflow.");
  console.log("Read-only image, branding and mobile review passed.");
 }else{
 if(cancelOnly){
  fixtureId=randomUUID();
  const content=await auth.rpc("save_library_content",{target_org:org.data.org_id,target_id:fixtureId,request_id:randomUUID(),expected_version:null,content_title:title,content_caption:"Future preview cancellation check only.",content_category:"program",asset_id:null,asset_path:null});
  const sender=await service.from("whatsapp_senders").select("id").eq("org_id",org.data.org_id).eq("enabled",true).eq("label","FFT").single();
  if(content.error||sender.error)throw new Error("Cancellation fixture setup failed.");
  const groups=await service.from("channels").select("id,name").eq("org_id",org.data.org_id).eq("sender_id",sender.data.id).eq("is_selected",true).eq("is_active",true);
  const group=groups.data?.find(item=>item.name.toLowerCase().includes("home affairs"));if(!group)throw new Error("Approved test group missing.");
  const scheduled=await auth.rpc("create_content_schedule",{target_org:org.data.org_id,request_id:randomUUID(),target_content:fixtureId,expected_version:content.data[0].content_updated_at,target_sender:sender.data.id,target_channels:[group.id],target_times:["2099-01-15T14:30:00Z","2099-01-22T16:15:00Z"]});
  if(scheduled.error)throw new Error("Cancellation fixture schedule failed.");
 }else{
 phase="library";await page.goto(origin+"/dashboard/content");await page.getByRole("heading",{name:"Content",exact:true}).waitFor();
 await page.waitForFunction(()=>Array.from(document.images).filter(image=>image.getClientRects().length>0).every(image=>image.complete&&image.naturalWidth>0));
 await page.screenshot({path:resolve(output,"content-desktop.png"),fullPage:true});
 phase="create-content";await page.getByRole("link",{name:"＋ Add content",exact:true}).click();
 await page.getByLabel("Internal name",{exact:true}).fill(title);
 await page.getByLabel("Library category",{exact:true}).selectOption("program");
 await page.getByLabel("WhatsApp message",{exact:true}).fill("Preview verification only. This future schedule will be canceled before any delivery.");
 await page.screenshot({path:resolve(output,"content-form-desktop.png"),fullPage:true});
 await page.getByRole("button",{name:"Save to library",exact:true}).click();
 await page.getByRole("heading",{name:"Content",exact:true}).waitFor();
 const found=await service.from("content_items").select("id").eq("org_id",org.data.org_id).eq("title",title).single();
 if(found.error)throw new Error("Preview fixture not saved.");fixtureId=found.data.id;
 console.log("Content create UI passed.");
 const card=page.getByRole("article").filter({has:page.getByRole("heading",{name:title,exact:true})});
 phase="planner";await card.getByRole("link",{name:"Schedule",exact:true}).click();
 const dialog=page.getByRole("dialog");await dialog.waitFor();
 await dialog.getByLabel("Send from",{exact:true}).selectOption({label:"FFT"});
 if(await dialog.getByRole("checkbox").count()!==1)throw new Error("Expected exactly one approved test group for this sender.");
 await dialog.getByRole("checkbox").check();
 await dialog.getByLabel("Planning month",{exact:true}).fill("2099-01");
 await dialog.getByRole("button",{name:"Post on 2099-01-15",exact:true}).click();
 await dialog.getByRole("button",{name:"Post on 2099-01-22",exact:true}).click();
 await dialog.getByLabel("Shared time",{exact:true}).fill("09:30");
 await dialog.locator("summary").filter({hasText:"Adjust individual dates"}).click();
 await dialog.getByLabel("Posting time 1 on 2099-01-22",{exact:true}).fill("11:15");
 await page.screenshot({path:resolve(output,"planner-desktop.png"),fullPage:true});
 phase="review";await dialog.getByRole("button",{name:"Review schedule →",exact:true}).click();
 await dialog.getByRole("heading",{name:"Review your schedule",exact:true}).waitFor();
 await page.screenshot({path:resolve(output,"review-desktop.png"),fullPage:true});
 phase="confirm-future-batch";await dialog.getByRole("button",{name:"Confirm 2 posts",exact:true}).click();
 await dialog.getByRole("heading",{name:"2 posts scheduled",exact:true}).waitFor();
 const posts=await service.from("posts").select("id").eq("content_id",fixtureId).eq("org_id",org.data.org_id);
 if(posts.error||posts.data.length!==2)throw new Error("Expected two reviewed future occurrences.");
 const times=await service.from("post_channels").select("scheduled_at").in("post_id",posts.data.map(post=>post.id)).order("scheduled_at");
 if(times.error||times.data.length!==2||!times.data[0].scheduled_at.startsWith("2099-01-15T14:30")||!times.data[1].scheduled_at.startsWith("2099-01-22T16:15"))throw new Error("Toronto override times did not persist.");
 await dialog.getByRole("button",{name:"View schedule",exact:true}).click();
 await page.getByRole("heading",{name:"Schedule",exact:true}).waitFor();
 await page.screenshot({path:resolve(output,"month-desktop.png"),fullPage:true});
 phase="week";await page.getByRole("navigation",{name:"Schedule view"}).getByRole("link",{name:"Week",exact:true}).click();
 await page.getByLabel("Weekly schedule",{exact:true}).waitFor();
 await page.screenshot({path:resolve(output,"week-desktop.png"),fullPage:true});
 console.log("Reviewed batch and week/month views passed; dates are in 2099, with no dispatch.");
 phase="mobile";await page.setViewportSize({width:390,height:844});await page.goto(origin+"/dashboard/content");
 await page.getByRole("heading",{name:"Content",exact:true}).waitFor();
 if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))throw new Error("Library overflow at mobile width.");
 await page.screenshot({path:resolve(output,"content-mobile.png"),fullPage:true});
 await page.goto(origin+"/dashboard/schedule?month=2099-01");await page.getByRole("button",{name:"＋ Plan schedule",exact:true}).click();
 await page.getByRole("dialog").waitFor();
 if(!await page.getByRole("dialog").evaluate(element=>element.scrollWidth<=element.clientWidth+1))throw new Error("Planner overflow at mobile width.");
 await page.screenshot({path:resolve(output,"planner-mobile.png"),fullPage:true});
 await page.getByRole("group",{name:"Select posting dates",exact:true}).scrollIntoViewIfNeeded();
 await page.screenshot({path:resolve(output,"planner-dates-mobile.png"),fullPage:true});
 await page.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();
 }
 phase="cancel-batch";await page.setViewportSize({width:1440,height:1000});
 await page.goto(origin+"/dashboard/schedule?month=2099-01");
 await page.locator("summary").filter({hasText:"Recent schedule batches"}).click();
 const batch=page.getByRole("listitem").filter({hasText:title});await batch.getByRole("button",{name:"Cancel remaining",exact:true}).click();
 await page.getByRole("dialog").getByRole("button",{name:"Cancel remaining posts",exact:true}).click();
 await page.getByText("2 unprocessed posts canceled. 0 processed posts retained.",{exact:true}).waitFor();
 if(problems.length)throw new Error("Browser runtime/hydration issue.");
 console.log(cancelOnly?"Batch cancellation passed.":"Mobile layout and batch cancellation passed. No runtime/hydration errors.");
 }
}catch(error){console.error("Content preview check stopped at: "+phase);console.error(String(error?.message??"UI check failed").slice(0,1200));if(page)await page.screenshot({path:resolve(output,"failure.png"),fullPage:true}).catch(()=>{});process.exitCode=1;
}finally{
 await context?.close();await browser?.close();await auth.auth.signOut({scope:"local"});
 if(!fixtureId){const found=await service.from("content_items").select("id").eq("org_id",org.data.org_id).eq("title",title).maybeSingle();fixtureId=found.data?.id;}
 if(fixtureId){
  const posts=await service.from("posts").select("id").eq("org_id",org.data.org_id).eq("content_id",fixtureId);
  const ids=(posts.data??[]).map(post=>post.id);
  if(ids.length){const pcs=await service.from("post_channels").select("id").in("post_id",ids);const attempts=pcs.data?.length?await service.from("deliveries").select("id").in("post_channel_id",pcs.data.map(pc=>pc.id)):{data:[]};if(attempts.data?.length)throw new Error("Unexpected preview attempts; fixture history preserved for review.");await service.from("post_channels").delete().in("post_id",ids);await service.from("posts").delete().in("id",ids);}
  const batchDelete=await service.from("schedule_batches").delete().eq("org_id",org.data.org_id).eq("content_id",fixtureId);
  const contentDelete=await service.from("content_items").delete().eq("org_id",org.data.org_id).eq("id",fixtureId).eq("title",title);
  if(batchDelete.error||contentDelete.error)throw new Error("Preview fixture cleanup needs review.");
 }
}
