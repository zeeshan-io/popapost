/** Group keys are private provider identifiers, compared only on the server. */
export interface ClashGroup { id:string; orgId:string; groupKey:string; name:string; }
export interface ClashCandidate {
  postId:string; orgId:string; groupKey:string; scheduledAt:string;
  title:string|null; senderLabel:string|null; status:string; batchId?:string|null;
}
/** Safe presentation data: never return group keys, phone numbers or captions. */
export interface ScheduleClash {
  postId:string; title:string; groupName:string; senderLabel:string; scheduledAt:string;
}
export function findScheduleClashes(input:{
  orgId:string; groups:ClashGroup[]; instants:string[]; candidates:ClashCandidate[];
  excludePostId?:string; excludeBatchId?:string;
}):ScheduleClash[] {
  const groups=new Map(input.groups.filter(g=>g.orgId===input.orgId&&g.groupKey).map(g=>[g.groupKey,g.name]));
  const instants=new Set(input.instants.map(Date.parse));
  const found=new Map<string,ScheduleClash>();
  for(const row of input.candidates){
    if(row.orgId!==input.orgId||row.postId===input.excludePostId
      ||(input.excludeBatchId&&row.batchId===input.excludeBatchId)
      ||row.status==='draft'||row.status==='canceled'||!groups.has(row.groupKey)
      ||!Number.isFinite(Date.parse(row.scheduledAt))||!instants.has(Date.parse(row.scheduledAt)))continue;
    const scheduledAt=new Date(row.scheduledAt).toISOString();
    found.set(JSON.stringify([row.postId,row.groupKey,scheduledAt]),{
      postId:row.postId,title:row.title?.trim()||'Untitled post',
      groupName:groups.get(row.groupKey)?.trim()||'Approved group',
      senderLabel:row.senderLabel?.trim()||'Unavailable WhatsApp number',scheduledAt,
    });
  }
  return [...found.values()].sort((a,b)=>a.scheduledAt.localeCompare(b.scheduledAt)||a.groupName.localeCompare(b.groupName)||a.postId.localeCompare(b.postId));
}
export function scheduleClashFingerprint(clashes:ScheduleClash[]):string {
  return JSON.stringify(clashes.map(c=>[c.postId,c.scheduledAt,c.groupName,c.senderLabel,c.title]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
}
