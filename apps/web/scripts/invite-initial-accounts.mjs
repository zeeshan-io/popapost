// Operator-only bootstrap: no credentials or invitation URLs are logged.
// Account invitations use real email verification; no generated passwords.
import {createClient} from "@supabase/supabase-js";
import {parseEnv} from "node:util";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
const repo=resolve(fileURLToPath(new URL("..",import.meta.url)),"../..");
const inputs=parseEnv(readFileSync(resolve(repo,"deploy/env/masjid-khadijah-setup.env"),"utf8"));
if(process.env.SUPABASE_URL!==`https://${inputs.SUPABASE_PROJECT_REF}.supabase.co`||!process.env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_"))throw new Error("Wrong setup environment.");
const client=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const organization=await client.from("organizations").select("id").eq("slug","masjid-khadijah").single();
if(organization.error||!organization.data?.id)throw new Error("Initial workspace unavailable.");
const membershipCount=await client.from("memberships").select("id",{count:"exact",head:true}).eq("org_id",organization.data.id);
if(membershipCount.error||membershipCount.count!==0)throw new Error("Workspace already has members; use owner-managed Team invitations instead of repeating initial setup.");
for(const [role,email] of [["owner",inputs.INITIAL_OWNER_EMAIL],...[inputs.INITIAL_ADMIN_EMAILS].flatMap(value=>value.split(",").filter(Boolean).map(email=>["admin",email.trim()]))]){
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error("Invalid initial account email.");
 const result=await client.auth.admin.inviteUserByEmail(email,{redirectTo:`https://${inputs.APP_DOMAIN}/auth/callback?next=/reset-password`});
 console.log(JSON.stringify({role,status:result.error?"invitation_failed":"invitation_sent",errorCode:result.error?.code??null,userCreated:!!result.data?.user}));
 if(result.error){process.exitCode=1;break;}
 const user=result.data.user;
 if(!user?.id||user.email?.toLowerCase()!==email.toLowerCase())throw new Error("Invited account did not match the authorized address.");
 // One-time trusted initial bootstrap only. No existing membership is promoted,
 // no email is marked verified, and the privileged key never enters the web app.
 const prior=await client.from("memberships").select("id").eq("user_id",user.id).limit(1);
 if(prior.error||prior.data?.length)throw new Error("Invited account already has workspace access; operator review required.");
 const created=await client.from("memberships").insert({user_id:user.id,org_id:organization.data.id,role});
 console.log(JSON.stringify({role,status:created.error?"membership_failed":"membership_ready",errorCode:created.error?.code??null}));
 if(created.error){process.exitCode=1;break;}
}
