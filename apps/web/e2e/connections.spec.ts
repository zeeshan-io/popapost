import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { runDeliveryWorkerOnce } from "../../../packages/delivery-worker/src/runner";

const api=process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const key=process.env.POPAPOST_TEST_SERVICE_KEY!;
const waha=process.env.WAHA_BASE_URL!;
const controlKey=process.env.POPAPOST_TEST_WAHA_CONTROL!;
const origin="http://localhost:3040";
const options={auth:{persistSession:false,autoRefreshToken:false}};

test("two senders, explicit routing, outage review and reconnect isolation",async({page,browser},info)=>{
  test.setTimeout(240_000);
  // Both endpoints and the control key must come from the isolated harness.
  expect(new URL(api).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
  expect(new URL(api).port).toBe("55631");
  expect(new URL(waha).hostname).toBe("127.0.0.1");
  expect(controlKey.length).toBe(48);
  const service=createClient(api,key,options),adminApi=createClient(api,anon,options);
  const suffix=randomUUID().slice(0,8),password=`Local-${randomBytes(18).toString("hex")}!`;
  const ownerEmail=`sender-owner-${suffix}@example.invalid`,adminEmail=`sender-admin-${suffix}@example.invalid`;
  const users:string[]=[];let orgId:string|undefined;
  const adminContext=await browser.newContext({viewport:info.project.use.viewport});
  const adminPage=await adminContext.newPage();
  const problems:string[]=[];
  for(const p of [page,adminPage])p.on("pageerror",()=>problems.push("browser exception"));
  async function control(body:Record<string,unknown>){
    const result=await fetch(`${waha}/_control`,{method:"POST",headers:{"x-control-key":controlKey,"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(!result.ok)throw new Error("Synthetic provider control failed.");
  }
  async function attempts(){
    const result=await fetch(`${waha}/_control/stats`,{headers:{"x-control-key":controlKey}});
    return (await result.json()).attempts as Array<{session:string;destination:string}>;
  }
  async function login(p:Page,email:string){
    await p.goto(`${origin}/login`);await p.getByLabel("Email",{exact:true}).fill(email);
    await p.getByLabel("Password",{exact:true}).fill(password);await p.getByRole("button",{name:"Sign in",exact:true}).click();
    await expect(p.getByRole("heading",{name:"Content",exact:true})).toBeVisible();
  }
  const card=(label:string)=>page.getByRole("region",{name:`Connection ${label}`,exact:true});
  async function add(label:string){
    await page.getByRole("button",{name:"Add number",exact:true}).click();
    const dialog=page.getByRole("dialog");await dialog.getByLabel("Label this number",{exact:true}).fill(label);
    await dialog.getByRole("checkbox").check();await dialog.getByRole("button",{name:"Add connection",exact:true}).click();
    await expect(dialog).toHaveCount(0);await expect(card(label)).toBeVisible();
    const record=await service.from("whatsapp_senders").select("id,session_ref").eq("org_id",orgId!).eq("label",label).eq("enabled",true).single();
    if(record.error)throw new Error("Synthetic sender missing.");
    await control({session:record.data.session_ref,state:"WORKING"});
    await card(label).getByRole("button",{name:"Refresh status",exact:true}).click();
    await expect(card(label).getByText("Connected",{exact:true})).toBeVisible();
    return record.data;
  }
  async function approve(label:string,name:string){
    await card(label).getByRole("button",{name:"Fetch groups",exact:true}).click();
    await card(label).getByRole("button",{name:`Approve ${name}`,exact:true}).click();
    await expect(card(label).getByRole("list",{name:`Approved groups for ${label}`})).toContainText(name);
  }
  async function schedule(title:string,sender:string,group:string){
    await adminPage.goto(`${origin}/dashboard/posts/new`);
    await adminPage.getByLabel("Internal title",{exact:false}).fill(title);
    await adminPage.getByLabel("WhatsApp caption",{exact:true}).fill("Synthetic local verification only.");
    const sharp=createRequire(realpathSync(resolve(process.cwd(),"node_modules/next/package.json")))("sharp");
    const image=await sharp({create:{width:24,height:24,channels:3,background:{r:21,g:128,b:61}}}).jpeg().toBuffer();
    await adminPage.locator('input[type="file"]').setInputFiles({name:"synthetic.jpg",mimeType:"image/jpeg",buffer:image});
    const picker=adminPage.getByLabel("Send from",{exact:true});
    await picker.selectOption(sender);
    const box=adminPage.getByRole("checkbox",{name:`Publish to ${group}`,exact:true});await box.check();
    const other=(await picker.locator("option").evaluateAll(elements=>elements.map(el=>(el as HTMLOptionElement).value))).find(value=>value&&value!==sender);
    if(!other)throw new Error("Synthetic alternate sender missing.");
    await picker.selectOption(other);
    await picker.selectOption(sender);await expect(box).not.toBeChecked();await box.check();
    await adminPage.getByLabel("Date and time",{exact:true}).fill("2099-01-15T12:00");
    await adminPage.getByRole("button",{name:"Schedule post",exact:true}).click();
    await expect(adminPage.getByRole("heading",{name:"Post scheduled",exact:true})).toBeVisible();
    const record=await service.from("posts").select("id,sender_id").eq("org_id",orgId!).eq("title",title).single();
    if(record.error)throw new Error("Synthetic scheduled post missing.");
    expect(record.data.sender_id===sender).toBe(true);return record.data.id;
  }
  async function due(id:string){
    const result=await service.from("post_channels").update({scheduled_at:new Date(Date.now()-1000).toISOString()}).eq("org_id",orgId!).eq("post_id",id);
    if(result.error)throw new Error("Synthetic due time update failed.");
  }
  async function tick(){return runDeliveryWorkerOnce({supabaseUrl:api,supabaseSecretKey:key,wahaBaseUrl:waha,wahaApiKey:process.env.WAHA_API_KEY!,workerId:`synthetic-${suffix}`,batchSize:10});}
  let main:{id:string;session_ref:string},youth:{id:string;session_ref:string};
  try{
    for(const email of [ownerEmail,adminEmail]){
      const result=await service.auth.admin.createUser({email,password,email_confirm:true});
      if(result.error||!result.data.user)throw new Error("Synthetic account creation failed.");users.push(result.data.user.id);
    }
    const org=await service.from("organizations").insert({name:"Synthetic Masjid",slug:`senders-${suffix}`}).select("id").single();
    if(org.error)throw new Error("Synthetic organization failed.");orgId=org.data.id;
    expect((await service.from("memberships").insert([{org_id:orgId,user_id:users[0],role:"owner"},{org_id:orgId,user_id:users[1],role:"admin"}])).error).toBeNull();
    await login(page,ownerEmail);await page.goto(`${origin}/dashboard/connections`);
    main=await add("Main announcements");youth=await add("Youth programs");
    await approve("Main announcements","Shared announcements");
    await approve("Youth programs","Youth events");await approve("Youth programs","Shared announcements");
    expect((await service.from("channels").select("id").eq("org_id",orgId).eq("external_id","100000000001@g.us")).data?.length).toBe(2);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath("two-senders-owner.png"),fullPage:true});
    await login(adminPage,adminEmail);await adminPage.goto(`${origin}/dashboard/connections`);
    await expect(adminPage.getByRole("button",{name:"Add number",exact:true})).toHaveCount(0);
    await expect(adminPage.getByRole("button",{name:"Fetch groups",exact:true})).toHaveCount(0);
    expect((await adminApi.auth.signInWithPassword({email:adminEmail,password})).error).toBeNull();
    expect((await adminApi.rpc("disable_whatsapp_sender",{target_id:main.id})).error!==null).toBe(true);
    const mainPost=await schedule("Synthetic Main post",main.id,"Shared announcements");
    const youthPost=await schedule("Synthetic Youth post",youth.id,"Youth events");
    await control({session:youth.session_ref,state:"STOPPED"});await due(mainPost);await due(youthPost);
    const first=await tick();expect(first.submitted).toBe(1);
    let sent=await attempts();expect(sent.filter(item=>item.session===main.session_ref).length).toBe(1);
    expect(sent.some(item=>item.session===youth.session_ref)).toBe(false);
    expect((await service.from("post_channels").select("hold_reason").eq("post_id",youthPost).single()).data?.hold_reason).toBe("connection_unavailable");
    await control({session:youth.session_ref,state:"WORKING"});
    await card("Youth programs").getByRole("button",{name:"Refresh status",exact:true}).click();
    expect((await tick()).submitted).toBe(0);
    await expect(page.getByRole("heading",{name:"Posts needing review",exact:true})).toBeVisible();
    const held=page.getByRole("listitem").filter({has:page.getByRole("heading",{name:"Synthetic Youth post",exact:true})});
    await held.getByLabel("New time with original sender",{exact:true}).fill("2099-01-16T12:00");
    await held.getByRole("button",{name:"Reschedule after review",exact:true}).click();
    await expect(page.getByText("Post rescheduled after review.",{exact:true})).toBeVisible();
    await due(youthPost);expect((await tick()).submitted).toBe(1);
    sent=await attempts();expect(sent.filter(item=>item.session===youth.session_ref).length).toBe(1);
    const oldPost=await schedule("Synthetic replacement review",youth.id,"Youth events");
    await card("Youth programs").getByRole("button",{name:"Reconnect / replace",exact:true}).click();
    const dialog=page.getByRole("dialog");await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button",{name:"Create fresh connection",exact:true}).click();await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("heading",{name:"Posts needing review",exact:true})).toBeVisible();
    const replacement=await service.from("whatsapp_senders").select("id,session_ref").eq("org_id",orgId).eq("label","Youth programs").eq("enabled",true).single();
    if(replacement.error)throw new Error("Replacement generation missing.");
    expect(replacement.data.id!==youth.id).toBe(true);
    expect((await service.from("posts").select("sender_id").eq("id",oldPost).single()).data?.sender_id===youth.id).toBe(true);
    await due(oldPost);expect((await tick()).submitted).toBe(0);
    expect((await attempts()).length).toBe(sent.length);
    // A provider error after dispatch is an uncertain outcome, never retried.
    const ambiguousPost=await schedule("Synthetic uncertain outcome",main.id,"Shared announcements");
    await control({session:main.session_ref,failSend:true});await due(ambiguousPost);
    expect((await tick()).failed).toBe(1);const afterUnknown=(await attempts()).length;
    expect((await tick()).submitted).toBe(0);expect((await attempts()).length).toBe(afterUnknown);
    await page.reload();await page.screenshot({path:info.outputPath("reconnect-review.png"),fullPage:true});
    expect(problems).toEqual([]);
  }finally{
    await adminContext.close();
    if(orgId){
      const media=await service.from("posts").select("image_path").eq("org_id",orgId);
      const paths=(media.data??[]).flatMap(row=>row.image_path?[row.image_path]:[]);
      if(paths.length)await service.storage.from("post-media").remove(paths);
      // Production history uses RESTRICT FKs; remove only this fixture's
      // worker records in dependency order before deleting its organization.
      for(const table of ["waha_session_send_slots","delivery_payloads","delivery_runtime","deliveries"]){
        const deleted=await service.from(table).delete().eq("org_id",orgId);
        if(deleted.error)throw new Error("Synthetic delivery cleanup failed.");
      }
      const deleted=await service.from("organizations").delete().eq("id",orgId);
      if(deleted.error)throw new Error("Synthetic organization cleanup failed.");
    }
    for(const user of users)await service.auth.admin.deleteUser(user);
  }
});
