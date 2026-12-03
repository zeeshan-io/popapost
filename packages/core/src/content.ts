import { Temporal } from "@js-temporal/polyfill";
import { isUuid, toScheduledInstant } from "./validation";

export const CONTENT_CATEGORIES = ["program", "event", "announcement", "other"] as const;
export type ContentCategory = typeof CONTENT_CATEGORIES[number];
export const MAX_BATCH_OCCURRENCES = 93;
export interface ContentInput { title:string; caption:string; category:string; }
export function validateContent(input:ContentInput) {
  const errors:Record<string,string>={};
  const title=typeof input.title==="string"?input.title.trim():"";
  const caption=typeof input.caption==="string"?input.caption.trim():"";
  if(!title||title.length>120)errors.title="Enter an internal name with 1–120 characters.";
  if(!caption||caption.length>4096)errors.caption="Enter a message with 1–4,096 characters.";
  if(!CONTENT_CATEGORIES.includes(input.category as ContentCategory))errors.category="Choose a content category.";
  return Object.keys(errors).length?{success:false as const,errors}:{success:true as const,value:{title,caption,category:input.category as ContentCategory}};
}
export interface PlanningSlot { date:string; time:string; }
export interface BulkScheduleInput {
  requestId:string;contentId:string;contentVersion:string;senderId:string;channelIds:string[];slots:PlanningSlot[];
}
export function validateBulkSchedule(input:BulkScheduleInput,timezone:string,now=new Date().toISOString()) {
  const errors:Record<string,string>={};
  if(!isUuid(input.requestId)||!isUuid(input.contentId))errors.content="Choose saved content.";
  try{Temporal.Instant.from(input.contentVersion);}catch{errors.content="Refresh the saved content before scheduling.";}
  if(!isUuid(input.senderId))errors.sender="Choose a WhatsApp number.";
  if(!Array.isArray(input.channelIds)||!input.channelIds.length||input.channelIds.length>50
    ||input.channelIds.some(id=>typeof id!=="string"||!isUuid(id))||new Set(input.channelIds).size!==input.channelIds.length)errors.channels="Choose 1–50 distinct approved groups.";
  if(!Array.isArray(input.slots)||!input.slots.length||input.slots.length>MAX_BATCH_OCCURRENCES)errors.dates=`Choose 1–${MAX_BATCH_OCCURRENCES} posting times.`;
  const instants:string[]=[];
  for(const slot of Array.isArray(input.slots)?input.slots.slice(0,MAX_BATCH_OCCURRENCES+1):[]){
    const instant=slot&&/^\d{4}-\d{2}-\d{2}$/.test(slot.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time)?toScheduledInstant(`${slot.date}T${slot.time}`,timezone):null;
    if(!instant){errors.times="Choose valid dates and times. Skipped or repeated daylight-saving times need a different time.";continue;}
    if(Date.parse(instant)<=Date.parse(now))errors.times="Every posting time must be in the future.";
    instants.push(instant);
  }
  if(new Set(instants).size!==instants.length)errors.times="Each posting date and time must be unique.";
  if(instants.length*(input.channelIds?.length??0)>1000)errors.channels="This batch exceeds 1,000 group deliveries. Split it into smaller batches.";
  return Object.keys(errors).length?{success:false as const,errors}:{success:true as const,value:{...input,instants:instants.sort()}};
}
