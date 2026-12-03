import { isUuid, type ContentCategory, type WhatsAppSenderOption } from "@popapost/core";
import { getCurrentPostContext } from "@/lib/posts/context";
import type { PublishingChannelOption } from "@/lib/posts/types";

export interface ContentItem {
  id:string;title:string;caption:string;category:ContentCategory;asset_post_id:string|null;
  image_path:string|null;imageUrl:string|null;archived_at:string|null;updated_at:string;
}
const columns="id,title,caption,category,asset_post_id,image_path,archived_at,updated_at";
function previews(rows:Omit<ContentItem,"imageUrl">[]) {
  // Same-origin, authenticated previews avoid expiring bearer links and storage
  // host/port restrictions in embedded browsers. Posters never become public.
  return rows.map(row=>({...row,imageUrl:row.image_path?`/api/content/${row.id}/image?v=${encodeURIComponent(row.updated_at)}`:null}));
}

export async function listContent(input:{query?:string;archived?:boolean;page?:number;pageSize?:number}={}) {
  const current=await getCurrentPostContext({requirePublishing:true});if(!current.success)return current;
  const size=Math.max(1,Math.min(50,input.pageSize??24)),page=Math.max(1,Math.min(1000,input.page??1));
  let query=current.supabase.from("content_items").select(columns,{count:"exact"}).eq("org_id",current.context.orgId);
  query=input.archived?query.not("archived_at","is",null):query.is("archived_at",null);
  const term=(input.query??"").trim().slice(0,120).replace(/[\\%_]/g,"\\$&");
  if(term)query=query.ilike("title",`%${term}%`);
  const result=await query.order("updated_at",{ascending:false}).order("id").range((page-1)*size,page*size-1);
  if(result.error)return {success:false as const,error:"Content could not be loaded. Refresh and try again."};
  return {success:true as const,items:previews((result.data??[]) as Omit<ContentItem,"imageUrl">[]),count:result.count??0,page,pageSize:size};
}
export async function getContent(id:string) {
  if(!isUuid(id))return {success:false as const,error:"Content was not found."};
  const current=await getCurrentPostContext({requirePublishing:true});if(!current.success)return current;
  const result=await current.supabase.from("content_items").select(columns).eq("org_id",current.context.orgId).eq("id",id).single();
  if(result.error)return {success:false as const,error:"Content was not found or is no longer available."};
  const [item]=previews([result.data as Omit<ContentItem,"imageUrl">]);
  return {success:true as const,item};
}
export async function getPlannerOptions() {
  const current=await getCurrentPostContext({requirePublishing:true});if(!current.success)return current;
  const {supabase,context}=current;
  const [senders,groups,content,batches]=await Promise.all([
    supabase.from("whatsapp_senders").select("id,label,state,enabled").eq("org_id",context.orgId).eq("enabled",true).order("label").limit(10),
    supabase.from("channels").select("id,name,sender_id,metadata").eq("org_id",context.orgId).eq("platform","whatsapp").eq("is_selected",true).eq("is_active",true).not("sender_id","is",null).order("name").limit(1000),
    listContent({pageSize:30}),
    supabase.from("schedule_batches").select("id,occurrence_count,destination_count,created_at,content:content_items(title),sender:whatsapp_senders(label)").eq("org_id",context.orgId).order("created_at",{ascending:false}).limit(12),
  ]);
  if(senders.error||groups.error||batches.error||!content.success)return {success:false as const,error:"The schedule planner could not be loaded. Refresh and try again."};
  const active=new Set(senders.data.map(sender=>sender.id));
  const channels:PublishingChannelOption[]=groups.data.filter(group=>active.has(group.sender_id)).map(group=>({id:group.id,name:group.name,senderId:group.sender_id,participantCount:typeof group.metadata?.participant_count==="number"?group.metadata.participant_count:null}));
  return {success:true as const,timezone:context.timezone,senders:senders.data as WhatsAppSenderOption[],channels,content:content.items,batches:batches.data as unknown as ScheduleBatch[]};
}
export interface ScheduleBatch {id:string;occurrence_count:number;destination_count:number;created_at:string;content:{title:string}|null;sender:{label:string}|null;}
