// One-time operator bootstrap. Keeps its activation credential out of logs/chat.
import {createClient} from "@supabase/supabase-js";
import {parseEnv} from "node:util";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {resolve} from "node:path";
import {randomBytes,randomUUID,createHash} from "node:crypto";
import {buildActivationLink} from "../src/lib/access/invitation-link.mjs";
const repo=resolve(import.meta.dirname,'../../..'),inputs=parseEnv(readFileSync(resolve(repo,'deploy/env/masjid-khadijah-setup.env'),'utf8'));
if(process.env.SUPABASE_URL!==`https://${inputs.SUPABASE_PROJECT_REF}.supabase.co`||!process.env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_')||!inputs.INITIAL_DEVELOPER_EMAIL)throw new Error('Wrong bootstrap environment.');
const admin=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const output=resolve(repo,'deploy/env/developer-activation.json');
const pending=existsSync(output)?JSON.parse(readFileSync(output,'utf8')):{id:randomUUID(),token:randomBytes(32).toString('hex'),email:inputs.INITIAL_DEVELOPER_EMAIL,origin:`https://${inputs.APP_DOMAIN}`};
if(pending.email!==inputs.INITIAL_DEVELOPER_EMAIL||pending.origin!==`https://${inputs.APP_DOMAIN}`)throw new Error('Bootstrap input changed; review required.');
writeFileSync(output,JSON.stringify(pending),{encoding:'utf8',mode:0o600});
let preparation=await admin.rpc('invitation_preparation',{target_id:pending.id});
if(preparation.error){const created=await admin.rpc('bootstrap_developer_invitation',{target_id:pending.id,invited_email:pending.email,invitation_hash:createHash('sha256').update(pending.token).digest('hex')});if(created.error)throw new Error('Bootstrap invitation unavailable.');preparation=await admin.rpc('invitation_preparation',{target_id:pending.id});}
if(preparation.error)throw new Error('Bootstrap preparation unavailable.');
const info=preparation.data;let userId=info.account_id;
if(!userId){const created=await admin.auth.admin.createUser({email:pending.email,email_confirm:false,app_metadata:{manual_activation:true,activation_invitation_id:pending.id}});if(created.error||!created.data.user)throw new Error('Bootstrap account creation failed.');userId=created.data.user.id;}
else if(!info.activated&&(!info.managed||info.managed_invitation!==pending.id))throw new Error('Existing pending account requires review.');
const bound=await admin.rpc('bind_manual_invitation',{target_id:pending.id,target_user:userId,is_new:!info.activated});if(bound.error)throw new Error('Bootstrap account binding failed.');
writeFileSync(output,JSON.stringify({...pending,url:buildActivationLink(pending.origin,pending.token)}),{encoding:'utf8',mode:0o600});
console.log(JSON.stringify({developerAccount:'activation_pending',link:'saved privately',emailSent:false,passwordAssigned:false}));
