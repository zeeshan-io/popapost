"use server";
import {currentTenant} from "@/lib/tenant";
import {accessBroker} from "@/lib/access/broker";
import {createClient} from "@/lib/supabase/server";
import {isInvitationToken,normalizeInvitationEmail} from "@popapost/core";
export async function inspectActivation(token:string){
 const tenant=await currentTenant();if(tenant.kind==="denied"||!isInvitationToken(token))return {success:false,error:"This invitation is unavailable."};
 return accessBroker({action:"inspect",token,orgId:tenant.kind==="bound"?tenant.orgId:null});
}
export async function activateAccount(input:{token:string;email:string;password:string}){
 const tenant=await currentTenant();
 if(tenant.kind==="denied"||!isInvitationToken(input.token)||!normalizeInvitationEmail(input.email)||input.password.length<8||input.password.length>128)return {success:false,error:"Review your email and password."};
 const result=await accessBroker({action:"redeem",...input,orgId:tenant.kind==="bound"?tenant.orgId:null});
 if(!result.success||!result.session)return {success:false,error:result.error??"Activation could not be completed."};
 const supabase=await createClient();const saved=await supabase.auth.setSession(result.session);
 if(saved.error)return {success:false,error:"Your account was activated, but sign-in could not be completed. Use Sign in."};
 return {success:true,next:result.role==="developer"?"/developer":"/dashboard"};
}
