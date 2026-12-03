// Focused integration against isolated local Auth/Postgres. No WhatsApp or SMTP.
import {createClient} from "@supabase/supabase-js";
import ts from "typescript";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {randomUUID,randomBytes,createHash,webcrypto} from "node:crypto";
import vm from "node:vm";
import assert from "node:assert/strict";
import {resolve} from "node:path";
const repo=resolve(import.meta.dirname,"../../.."),tag=randomUUID().slice(0,8);
const cli=spawnSync('cmd.exe',['/d','/s','/c','npx --yes supabase@2.122.1 status -o json'],{cwd:repo,encoding:'utf8',windowsHide:true});
if(cli.status!==0)throw new Error('Isolated database unavailable.');
const config=JSON.parse(cli.stdout);if(new URL(config.API_URL).hostname!=='127.0.0.1'||new URL(config.API_URL).port!=='55631')throw new Error('Refusing non-local access verification.');
const admin=createClient(config.API_URL,config.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const orgA=randomUUID(),orgB=randomUUID(),users=[],tokens=[],invites=[];
function sql(source){const run=spawnSync('docker',['exec','-i','supabase_db_popapost-local','psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-q'],{input:source,encoding:'utf8',windowsHide:true});if(run.status!==0)throw new Error('Local SQL verification failed: '+run.stderr.slice(0,900));return run.stdout;}
async function fixture(name){const email=`access-${tag}-${name}@example.invalid`,password=randomBytes(20).toString('hex');const r=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(r.error);users.push(r.data.user.id);const c=createClient(config.API_URL,config.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});const login=await c.auth.signInWithPassword({email,password});assert.ifError(login.error);return {id:r.data.user.id,email,password,token:login.data.session.access_token,client:c};}
let handler;
const code=ts.transpileModule(readFileSync(resolve(repo,'supabase/functions/manage-access/index.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const context=vm.createContext({exports:{},require:name=>{if(name!=='npm:@supabase/supabase-js@2.110.8')throw new Error('Unexpected dependency');return {createClient:(...args)=>{const c=createClient(...args),original=c.rpc.bind(c);c.rpc=async(name,args)=>{const r=await original(name,args);return r;};const make=c.auth.admin.createUser.bind(c.auth.admin);c.auth.admin.createUser=async args=>{const r=await make(args);if(r.data.user&&!users.includes(r.data.user.id))users.push(r.data.user.id);return r;};return c;}};},Deno:{env:{get:key=>({SUPABASE_URL:config.API_URL,SUPABASE_ANON_KEY:config.ANON_KEY,SUPABASE_SERVICE_ROLE_KEY:config.SERVICE_ROLE_KEY})[key]},serve:fn=>{handler=fn;}},Request,Response,URL,TextEncoder,Uint8Array,crypto:webcrypto,console:{log(){},error(){}}});vm.runInContext(code,context);
const hash=t=>createHash('sha256').update(t).digest('hex');
async function call(body,actor){const response=await handler(new Request('http://local/functions/v1/manage-access',{method:'POST',headers:{'Content-Type':'application/json',...(actor?{Authorization:`Bearer ${actor.token}`}:{})},body:JSON.stringify(body)}));return {status:response.status,body:await response.json()};}
async function invite(actor,email,role='admin',orgId=orgA){const token=randomBytes(32).toString('hex'),id=randomUUID();const r=await call({action:'create',id,email,role,orgId,tokenHash:hash(token)},actor);if(r.body.success)invites.push(id);return {...r,token,id,email,orgId};}
let count=0;function check(ok,label){assert.ok(ok,label);count++;}
try{
 const developer=await fixture('developer'),owner=await fixture('owner'),tenantAdmin=await fixture('admin'),member=await fixture('member'),existing=await fixture('existing');
 sql(`INSERT INTO public.organizations(id,name,slug) VALUES('${orgA}','Access fixture A','access-${tag}-a'),('${orgB}','Access fixture B','access-${tag}-b');INSERT INTO private.platform_developers(user_id) VALUES('${developer.id}');INSERT INTO public.memberships(user_id,org_id,role) VALUES('${owner.id}','${orgA}','owner'),('${tenantAdmin.id}','${orgA}','admin'),('${member.id}','${orgA}','member');`);
 const denied=await invite(member,`access-${tag}-denied@example.invalid`);check(!denied.body.success,'ordinary member cannot invite');
 const escalated=await invite(tenantAdmin,`access-${tag}-escalated@example.invalid`,'owner');check(!escalated.body.success,'admin cannot grant owner');
 const cross=await invite(tenantAdmin,`access-${tag}-cross@example.invalid`,'admin',orgB);check(!cross.body.success,'admin cannot invite across tenants');
 const invited=await invite(tenantAdmin,`access-${tag}-new@example.invalid`);check(invited.body.success,'admin can issue new-account link');
 const inspected=await call({action:'inspect',token:invited.token,orgId:orgA});check(inspected.body.invitation?.newAccount===true,'new account needs password activation');
 const prep=await admin.rpc('invitation_preparation',{target_id:invited.id});users.push(prep.data.account_id);
 const mismatch=await call({action:'redeem',token:invited.token,orgId:orgA,email:owner.email,password:'Fixture-only-password-123'});check(!mismatch.body.success,'email mismatch rejected without consuming link');
 const wrongOrg=await call({action:'inspect',token:invited.token,orgId:orgB});check(!wrongOrg.body.success,'wrong domain/tenant rejected');
 const activated=await call({action:'redeem',token:invited.token,orgId:orgA,email:invited.email,password:'Fixture-only-password-123'});check(activated.body.success&&activated.body.role==='admin','new password activation and membership succeed');
 const reused=await call({action:'redeem',token:invited.token,orgId:orgA,email:invited.email,password:'different-fixture-password-123'});check(!reused.body.success,'used link cannot reset password');
 const memberRow=await admin.from('memberships').select('role').eq('user_id',prep.data.account_id).eq('org_id',orgA).single();check(memberRow.data?.role==='admin','invitation role persisted');
 const existingInvite=await invite(owner,existing.email);check(existingInvite.body.success,'existing identity can be invited');
 const badPassword=await call({action:'redeem',token:existingInvite.token,orgId:orgA,email:existing.email,password:'wrong-password-123'});check(!badPassword.body.success,'existing user needs existing password');
 const existingJoined=await call({action:'redeem',token:existingInvite.token,orgId:orgA,email:existing.email,password:existing.password});check(existingJoined.body.success,'existing user joins with original password');
 const replaced=await invite(owner,`access-${tag}-replace@example.invalid`);const replacePrep=await admin.rpc('invitation_preparation',{target_id:replaced.id});users.push(replacePrep.data.account_id);const replacement=randomBytes(32).toString('hex');const regenerated=await call({action:'regenerate',id:replaced.id,tokenHash:hash(replacement)},owner);check(regenerated.body.success,'pending account link can be replaced');check(!(await call({action:'inspect',token:replaced.token,orgId:orgA})).body.success,'replaced link stops working');check((await call({action:'inspect',token:replacement,orgId:orgA})).body.success,'replacement works');
 const revoked=await owner.client.rpc('revoke_manual_invitation',{target_id:replaced.id});assert.ifError(revoked.error);check(!(await call({action:'inspect',token:replacement,orgId:orgA})).body.success,'revocation blocks unused credentials');
 const devRows=await developer.client.from('organizations').select('id').in('id',[orgA,orgB]);check(devRows.data?.length===0,'developer has no implicit tenant data access');
 const started=await developer.client.rpc('start_developer_support',{target_org:orgA,support_reason:'Initial fixture setup'});assert.ifError(started.error);
 check((await developer.client.rpc('workspace_role',{target_org:orgA})).data==='developer','explicit support session enables developer context');
 check((await developer.client.from('organizations').select('id').in('id',[orgA,orgB])).data?.length===1,'support session limited to selected tenant');
 const changed=await developer.client.from('organizations').update({name:'Access fixture A updated'}).eq('id',orgA);assert.ifError(changed.error);check(sql(`SELECT count(*) FROM private.access_audit WHERE actor_id='${developer.id}' AND org_id='${orgA}' AND action='support_mutation';`).includes('1'),'support mutation audited as developer');
 const ended=await developer.client.rpc('end_developer_support');assert.ifError(ended.error);check((await developer.client.rpc('workspace_role',{target_org:orgA})).data===null,'ending support removes access');
 const forged=await member.client.rpc('invitation_preparation',{target_id:invited.id});check(!!forged.error,'ordinary user cannot call privileged broker RPC');
 const expiring=await invite(owner,`access-${tag}-expiry@example.invalid`);check(expiring.body.success,'expiry fixture created');sql(`UPDATE private.manual_invitations SET expires_at=now()-interval '1 second' WHERE id='${expiring.id}';`);check(!(await call({action:'inspect',token:expiring.token,orgId:orgA})).body.success,'expired link rejected');
 const lostInviter=await invite(tenantAdmin,`access-${tag}-removed-inviter@example.invalid`);check(lostInviter.body.success,'inviter-removal fixture created');sql(`DELETE FROM public.memberships WHERE user_id='${tenantAdmin.id}' AND org_id='${orgA}';`);check(!(await call({action:'inspect',token:lostInviter.token,orgId:orgA})).body.success,'removed inviter cannot leave working links');
 await member.client.auth.updateUser({data:{role:'developer'}});check((await member.client.rpc('is_platform_developer')).data===false,'user-editable metadata cannot grant developer');
 const anonCreate=await call({action:'create',id:randomUUID(),email:'unused@example.invalid',orgId:orgA,role:'admin',tokenHash:hash(randomBytes(32).toString('hex'))});check(anonCreate.status===401,'anonymous invitation creation rejected');
 await developer.client.rpc('start_developer_support',{target_org:orgA,support_reason:'Check immediate role revocation'});sql(`UPDATE private.platform_developers SET enabled=false WHERE user_id='${developer.id}';`);check((await developer.client.rpc('workspace_role',{target_org:orgA})).data===null,'revoked developer loses active support access');
 const bootstrapId=randomUUID(),bootstrapToken=randomBytes(32).toString('hex'),bootstrapEmail=`access-${tag}-bootstrap@example.invalid`;
 const bootstrap=await admin.rpc('bootstrap_developer_invitation',{target_id:bootstrapId,invited_email:bootstrapEmail,invitation_hash:hash(bootstrapToken)});assert.ifError(bootstrap.error);
 const bootstrapUser=await admin.auth.admin.createUser({email:bootstrapEmail,email_confirm:false,app_metadata:{manual_activation:true,activation_invitation_id:bootstrapId}});assert.ifError(bootstrapUser.error);users.push(bootstrapUser.data.user.id);
 assert.ifError((await admin.rpc('bind_manual_invitation',{target_id:bootstrapId,target_user:bootstrapUser.data.user.id,is_new:true})).error);
 const bootstrapResult=await call({action:'redeem',token:bootstrapToken,orgId:orgA,email:bootstrapEmail,password:'Fixture-bootstrap-password-123'});check(bootstrapResult.body.success&&bootstrapResult.body.role==='developer','first developer activates with private link and chosen password');
 const firstDeveloper={token:bootstrapResult.body.session.access_token};
 const ownerInvite=await invite(firstDeveloper,`access-${tag}-new-owner@example.invalid`,'owner',orgB);check(ownerInvite.body.success,'developer can invite the initial workspace owner');
 const ownerActivated=await call({action:'redeem',token:ownerInvite.token,orgId:orgB,email:ownerInvite.email,password:'Fixture-owner-password-123'});check(ownerActivated.body.success&&ownerActivated.body.role==='owner','invited owner chooses password and gains only intended role');
 console.log(JSON.stringify({checks:count,result:'passed',scope:'isolated local Auth/Postgres; no SMTP or WhatsApp'}));
}finally{
 sql(`DELETE FROM private.manual_invitations WHERE org_id IN('${orgA}','${orgB}');DELETE FROM private.developer_support_sessions WHERE org_id IN('${orgA}','${orgB}');DELETE FROM private.access_audit WHERE org_id IN('${orgA}','${orgB}');DELETE FROM public.organizations WHERE id IN('${orgA}','${orgB}');`);
 for(const id of new Set(users)){sql(`DELETE FROM private.manual_invitations WHERE auth_user_id='${id}' OR invited_by='${id}';DELETE FROM private.platform_developers WHERE user_id='${id}';DELETE FROM private.access_audit WHERE actor_id='${id}';`);const r=await admin.auth.admin.deleteUser(id);if(r.error)throw new Error('Fixture account cleanup failed.');}
}
