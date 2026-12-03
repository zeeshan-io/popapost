import {getScheduleCalendarDays} from "@popapost/core";
import {Alert} from "@popapost/ui";
import {listSchedule} from "@/lib/schedule/list-schedule";
import {getPlannerOptions,getContent} from "@/lib/content/data";
import type {ScheduleView} from "./_components/schedule-controls";
import {ScheduleSection} from "./_components/schedule-section";
import {SchedulePlanner} from "./_components/schedule-planner";
import {BatchHistory} from "./_components/batch-history";
export const dynamic="force-dynamic";
export const revalidate=0;
export default async function SchedulePage({searchParams}:{searchParams:Promise<{month?:string;view?:string;day?:string;plan?:string;content?:string}>}){
 const params=await searchParams;
 const [result,options]=await Promise.all([listSchedule(params),getPlannerOptions()]);
 const view:ScheduleView=params.view==="week"?"week":params.view==="agenda"?"agenda":"calendar";
 const validDays=result.success?(result.value.weekRange?.days??getScheduleCalendarDays(result.value.monthRange.month)?.filter(day=>day.isCurrentMonth).map(day=>day.date)??[]):[];
 const selectedDay=typeof params.day==="string"&&validDays.includes(params.day)?params.day:undefined;
 const content=options.success?[...options.content]:[];
 if(typeof params.content==="string"&&!content.some(item=>item.id===params.content)){const chosen=await getContent(params.content);if(chosen.success&&!chosen.item.archived_at)content.unshift(chosen.item);}
 return <div className="mx-auto max-w-7xl space-y-6"><header className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-start"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Your publishing plan</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">Schedule</h1><p className="mt-2 text-sm text-muted-foreground">Build your week or month. Review every post before it goes out.</p></div>
 {options.success&&result.success&&<SchedulePlanner content={content} senders={options.senders} channels={options.channels} timezone={options.timezone} month={result.value.monthRange.month} todayDate={result.value.todayDate??""} initialDay={selectedDay} initialContentId={typeof params.content==="string"?params.content:undefined} initialOpen={params.plan==="1"}/>}
 </header>{!options.success&&<Alert tone="error">{options.error}</Alert>}<ScheduleSection result={result} view={view} selectedDay={selectedDay}/>{options.success&&<BatchHistory batches={options.batches} timezone={options.timezone}/>}</div>;
}
