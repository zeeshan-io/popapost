import {findScheduleClashes,isUuid,toScheduledInstant,type ScheduleClash,type PlanningSlot,type ClashCandidate} from '@popapost/core';
import {getCurrentPostContext} from '@/lib/posts/context';
import {verifyPublishingChannels} from '@/lib/posts/verify-channels';

export interface ScheduleClashInput {
  senderId:string;channelIds:string[];slots:PlanningSlot[];excludePostId?:string;excludeBatchId?:string;
}
export type ScheduleClashResult={success:true;clashes:ScheduleClash[]}|{success:false;error:string};
const unavailable=():ScheduleClashResult=>({success:false,error:'Schedule clashes could not be checked. Try again before saving.'});

export async function checkScheduleClashes(input:ScheduleClashInput):Promise<ScheduleClashResult> {
  if(!input||!isUuid(input.senderId)||!Array.isArray(input.channelIds)||input.channelIds.length<1||input.channelIds.length>50
    ||input.channelIds.some(id=>!isUuid(id))||new Set(input.channelIds).size!==input.channelIds.length
    ||!Array.isArray(input.slots)||!input.slots.length||input.slots.length>93
    ||input.channelIds.length*input.slots.length>1000
    ||(input.excludePostId!==undefined&&!isUuid(input.excludePostId))
    ||(input.excludeBatchId!==undefined&&!isUuid(input.excludeBatchId)))return unavailable();
  const current=await getCurrentPostContext({requirePublishing:true});
  if(!current.success)return current;
  const {supabase,context}=current;
  const instants:string[]=[];
  for(const slot of input.slots){
    if(!slot||!/^\d{4}-\d{2}-\d{2}$/.test(slot.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time))return unavailable();
    const instant=toScheduledInstant(`${slot.date}T${slot.time}`,context.timezone);
    if(!instant)return unavailable();instants.push(instant);
  }
  if(!await verifyPublishingChannels(supabase,context.orgId,input.channelIds,input.senderId))return unavailable();
  // RLS plus explicit tenant filters. Canonical group keys stay on the server.
  const selected=await supabase.from('channels').select('id,name,external_id').eq('org_id',context.orgId).in('id',input.channelIds);
  if(selected.error||selected.data?.length!==input.channelIds.length)return unavailable();
  const groupKeys=[...new Set(selected.data.map(g=>g.external_id as string))];
  const aliases=await supabase.from('channels').select('id,external_id').eq('org_id',context.orgId).eq('platform','whatsapp').in('external_id',groupKeys).limit(1000);
  if(aliases.error||!aliases.data||aliases.data.length>=1000)return unavailable();
  const groupById=new Map(aliases.data.map(g=>[g.id,g.external_id as string]));
  const channelIds=[...groupById.keys()];
  const rows:{post_id:string;channel_id:string;scheduled_at:string}[]=[];
  // Bounded chunks avoid oversized query URLs; never silently report a partial check.
  for(let offset=0;offset<channelIds.length;offset+=60){
    const result=await supabase.from('post_channels').select('post_id,channel_id,scheduled_at',{count:'exact'})
      .eq('org_id',context.orgId).eq('is_canceled',false).in('channel_id',channelIds.slice(offset,offset+60))
      .in('scheduled_at',[...new Set(instants)]).limit(200);
    if(result.error||result.count===null||result.count>200||rows.length+(result.data?.length??0)>200)return unavailable();
    rows.push(...(result.data??[]));
  }
  if(!rows.length)return {success:true,clashes:[]};
  const posts=await supabase.from('posts').select('id,title,status,sender_id,schedule_batch_id').eq('org_id',context.orgId).in('id',[...new Set(rows.map(r=>r.post_id))]);
  if(posts.error||!posts.data)return unavailable();
  const senderIds=[...new Set(posts.data.map(p=>p.sender_id).filter((id):id is string=>typeof id==='string'))];
  const senders=senderIds.length?await supabase.from('whatsapp_senders').select('id,label').eq('org_id',context.orgId).in('id',senderIds):{data:[],error:null};
  if(senders.error)return unavailable();
  const postById=new Map(posts.data.map(p=>[p.id,p]));
  const labels=new Map((senders.data??[]).map(s=>[s.id,s.label]));
  const candidates:ClashCandidate[]=rows.flatMap(row=>{
    const post=postById.get(row.post_id);if(!post)return [];
    return [{postId:post.id,orgId:context.orgId,groupKey:groupById.get(row.channel_id)??'',scheduledAt:row.scheduled_at,
      title:post.title,senderLabel:labels.get(post.sender_id)??null,status:post.status,batchId:post.schedule_batch_id}];
  });
  return {success:true,clashes:findScheduleClashes({orgId:context.orgId,
    groups:selected.data.map(g=>({id:g.id,orgId:context.orgId,groupKey:g.external_id,name:g.name})),
    instants,candidates,excludePostId:input.excludePostId,excludeBatchId:input.excludeBatchId})};
}
