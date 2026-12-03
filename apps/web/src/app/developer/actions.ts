"use server";
import {createClient} from "@/lib/supabase/server";
import {accessBroker} from "@/lib/access/broker";
import {isUuid,isInvitationToken,normalizeInvitationEmail} from "@popapost/core";
import {revalidatePath} from "next/cache";
async function developer(){const client=await createClient();const user=await client.auth.getUser();if(!user.data.user)return null;const role=await client.rpc("is_platform_developer");return role.data===true?client:null;}
function originFor(orgId:string){
 const registry=JSON.parse(process.env.POPAPOST_TENANT_DOMAINS??"{}");
 const host=Object.keys(registry).find(host=>registry[host]===orgId&&!['localhost','127.0.0.1'].includes(host));
 return host?`https://${host}`:null;
}
export async function openSupport(orgId:string,reason:string){
 const client=await developer(),origin=originFor(orgId);if(!client||!isUuid(orgId)||!origin)return {success:false,error:"This workspace's domain is not ready yet."};
 const result=await client.rpc("start_developer_support",{target_org:orgId,support_reason:reason});
 if(result.error)return {success:false,error:"Support could not start. Enter a reason of at least 8 characters."};
 revalidatePath('/developer');return {success:true,url:`${origin}/dashboard/content`};
}
export async function endSupport(){const client=await developer();if(!client)return {success:false};const result=await client.rpc("end_developer_support");revalidatePath('/developer');return {success:!result.error};}
export async function inviteClient(input:{orgId:string;id:string;email:string;role:string;tokenHash:string}){
 const client=await developer(),origin=originFor(input.orgId);
 if(!client||!origin||!isUuid(input.id)||!isUuid(input.orgId)||!normalizeInvitationEmail(input.email)||!['owner','admin'].includes(input.role)||!isInvitationToken(input.tokenHash))return {success:false,error:"Review the invitation and workspace domain."};
 const result=await accessBroker({action:'create',...input},true);revalidatePath('/developer');
 return result.success?{success:true,origin}:{success:false,error:result.error};
}
export async function createWorkspace(name:string,slug:string){const client=await developer();if(!client)return {success:false};const result=await client.rpc('create_client_workspace',{workspace_name:name,workspace_slug:slug});revalidatePath('/developer');return {success:!result.error,error:result.error?'Choose a unique lowercase workspace name and slug.':undefined};}
