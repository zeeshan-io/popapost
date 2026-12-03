import {createClient} from "npm:@supabase/supabase-js@2.110.8";

const url=Deno.env.get("SUPABASE_URL")!;
const publicKey=Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const options={auth:{persistSession:false,autoRefreshToken:false}};
const admin=createClient(url,serviceKey,options);
const hash=async(token:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,"0")).join("");
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const fail=()=>reply({success:false,error:"This invitation is unavailable, expired or already used. Ask the inviter for a new link."},400);
async function rpc(client:ReturnType<typeof createClient>,name:string,args:Record<string,unknown>={}){
 const result=await client.rpc(name,args);if(result.error)throw new Error("access_request_denied");return result.data;
}
async function handler(request:Request):Promise<Response>{
 if(request.method!=="POST")return reply({success:false},405);
 if(Number(request.headers.get("content-length")??0)>12000)return reply({success:false},413);
 let text:string;try{text=await request.text();if(text.length>12000)return reply({success:false},413);}catch{return fail();}
 let body:Record<string,unknown>;try{body=JSON.parse(text);}catch{return fail();}
 if(!body||typeof body!=="object")return fail();
 try{
  if(body.action==="create"||body.action==="regenerate"){
   // Verify an actual user JWT; never authorize with caller-supplied role/email.
   const authorization=request.headers.get("authorization")??"";
   if(!authorization.startsWith("Bearer "))return reply({success:false,error:"Sign in first."},401);
   const actor=createClient(url,publicKey,{...options,global:{headers:{Authorization:authorization}}});
   const current=await actor.auth.getUser();if(current.error||!current.data.user)return reply({success:false},401);
   if(!uuid(body.id)||typeof body.tokenHash!=="string"||!/^[0-9a-f]{64}$/.test(body.tokenHash))return fail();
   if(body.action==="regenerate")await rpc(actor,"regenerate_manual_invitation",{target_id:body.id,new_hash:body.tokenHash});
   else{
    if(!uuid(body.orgId)||typeof body.email!=="string"||!["owner","admin"].includes(String(body.role)))return fail();
    await rpc(actor,"create_manual_invitation",{target_org:body.orgId,target_id:body.id,invited_email:body.email,invitation_hash:body.tokenHash,invited_role:body.role});
   }
   const invitation=await rpc(admin,"invitation_preparation",{target_id:body.id});
   let accountId=invitation.account_id;
   let isNew=!invitation.activated;
   if(!accountId){
    const created=await admin.auth.admin.createUser({email:invitation.email,email_confirm:false,app_metadata:{manual_activation:true,activation_invitation_id:body.id}});
    if(created.error||!created.data.user)return fail();accountId=created.data.user.id;
   }else if(isNew&&(!invitation.managed||invitation.managed_invitation!==body.id)){
    return reply({success:false,error:"This account already has an activation in progress. Complete its original activation first."},409);
   }
   await rpc(admin,"bind_manual_invitation",{target_id:body.id,target_user:accountId,is_new:isNew});
   return reply({success:true});
  }
  if(body.action!=="inspect"&&body.action!=="redeem")return fail();
  if(typeof body.token!=="string"||!/^[0-9a-f]{64}$/.test(body.token)||(body.orgId!==null&&!uuid(body.orgId)))return fail();
  const suppliedHash=await hash(body.token),orgId=body.orgId;
  const invitation=await rpc(admin,"inspect_manual_invitation",{supplied_hash:suppliedHash,target_org:orgId});
  if(body.action==="inspect")return reply({success:true,invitation:{email:invitation.email,role:invitation.role,organizationName:invitation.organization_name,newAccount:invitation.new_account,expiresAt:invitation.expires_at}});
  if(typeof body.email!=="string"||body.email.trim().toLowerCase()!==invitation.email||typeof body.password!=="string"||body.password.length<8||body.password.length>128)return fail();
  const auth=createClient(url,publicKey,options);
  let claim:string;
  if(invitation.new_account){
   claim=await rpc(admin,"claim_manual_invitation",{supplied_hash:suppliedHash,target_org:orgId,invited_email:body.email});
   // Manual link activation is trusted delivery by the inviter. It is not an
   // independent mailbox ownership check. Never mint this session for an active user.
   const user=await admin.auth.admin.getUserById(invitation.user_id);
   if(user.error||!user.data.user||user.data.user.email_confirmed_at||user.data.user.app_metadata.activation_invitation_id!==invitation.id)return fail();
   const link=await admin.auth.admin.generateLink({type:"magiclink",email:invitation.email});
   if(link.error||link.data.user.id!==invitation.user_id||!link.data.properties.hashed_token)return fail();
   const session=await auth.auth.verifyOtp({token_hash:link.data.properties.hashed_token,type:"magiclink"});
   if(session.error||session.data.user?.id!==invitation.user_id)return fail();
   const password=await auth.auth.updateUser({password:body.password});if(password.error)return fail();
  }else{
   // A team link must never become a password-reset or impersonation credential.
   const signedIn=await auth.auth.signInWithPassword({email:invitation.email,password:body.password});
   if(signedIn.error||signedIn.data.user?.id!==invitation.user_id)return reply({success:false,error:"Sign in with the invited account's existing password."},400);
   claim=await rpc(admin,"claim_manual_invitation",{supplied_hash:suppliedHash,target_org:orgId,invited_email:body.email});
  }
  const role=await rpc(auth,"complete_manual_invitation",{supplied_hash:suppliedHash,supplied_claim:claim});
  const {data:{session}}=await auth.auth.getSession();if(!session)return fail();
  // Session credentials go only to the same-origin server action, which sets
  // HttpOnly-compatible SSR cookies; never log or embed them in invitation URLs.
  return reply({success:true,role,session:{access_token:session.access_token,refresh_token:session.refresh_token}});
 }catch{return fail();}
}
Deno.serve(handler);
