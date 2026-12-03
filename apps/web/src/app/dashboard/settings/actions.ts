"use server";
import {revalidatePath} from "next/cache";
import {hasJpegSignature} from "@popapost/core";
import {getCurrentPostContext} from "@/lib/posts/context";
import {BRAND_PRESETS,resolveBranding} from "@/lib/branding";
export async function saveBranding(form:FormData) {
  const current=await getCurrentPostContext({requireOwner:true});if(!current.success)return current;
  const name=form.get("displayName"),accent=form.get("accent"),choice=form.get("logoChoice"),logo=form.get("logo");
  if(typeof name!=="string"||!name.trim()||name.trim().length>80||typeof accent!=="string"||!Object.hasOwn(BRAND_PRESETS,accent)||!["initials","khadijah","current"].includes(String(choice)))return {success:false as const,error:"Choose a name, theme and logo option."};
  const organization=await current.supabase.from("organizations").select("name,branding").eq("id",current.context.orgId).single();
  if(organization.error)return {success:false as const,error:"Organization settings could not be loaded."};
  const existing=resolveBranding(organization.data.name,organization.data.branding,current.context.orgId);
  let logoUrl=choice==="khadijah"?"/branding/masjid-khadijah.png":choice==="current"?existing.logoUrl:null;
  if(logo instanceof File&&logo.size){
    if(logo.size>512000||!["image/png","image/jpeg"].includes(logo.type))return {success:false as const,error:"Choose a PNG or JPEG logo, 500 KB or smaller."};
    const bytes=new Uint8Array(await logo.arrayBuffer()),png=[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
    if(!(logo.type==="image/png"?png:hasJpegSignature(bytes)))return {success:false as const,error:"This file is not a valid PNG or JPEG."};
    const path=`${current.context.orgId}/${crypto.randomUUID()}.${logo.type==="image/png"?"png":"jpg"}`;
    const upload=await current.supabase.storage.from("organization-logos").upload(path,bytes,{contentType:logo.type,upsert:false,cacheControl:"3600"});
    if(upload.error)return {success:false as const,error:"The logo could not be uploaded. Try again."};
    logoUrl=current.supabase.storage.from("organization-logos").getPublicUrl(path).data.publicUrl;
  }
  const saved=await current.supabase.from("organizations").update({branding:{displayName:name.trim(),accent,logoUrl}}).eq("id",current.context.orgId).select("id").single();
  if(saved.error)return {success:false as const,error:"The appearance could not be saved. Refresh and try again."};
  revalidatePath("/dashboard","layout");return {success:true as const};
}
