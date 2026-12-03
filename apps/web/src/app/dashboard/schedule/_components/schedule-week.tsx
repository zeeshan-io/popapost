import Link from "next/link";
import type {ScheduleAgenda} from "@/lib/schedule/list-schedule";
import {getScheduleDateForInstant} from "@popapost/core";
import {ScheduleAgendaItem} from "./schedule-agenda-item";
import {formatScheduleTime} from "./schedule-formatting";
export function ScheduleWeek({agenda,selectedDay}:{agenda:ScheduleAgenda;selectedDay?:string}){
  if(!agenda.weekRange)return null;
  const range=agenda.weekRange,selected=range.days.includes(selectedDay??"")?selectedDay!:range.days.includes(agenda.todayDate??"")?agenda.todayDate!:range.startDate;
  const items=agenda.items.filter(item=>getScheduleDateForInstant(item.scheduledAt,agenda.timezone)===selected);
  return <div className="space-y-5"><div className="grid grid-cols-7 gap-1 xl:gap-2" aria-label="Weekly schedule">{range.days.map(date=>{
    const dayItems=agenda.items.filter(item=>getScheduleDateForInstant(item.scheduledAt,agenda.timezone)===date);
    return <Link key={date} href={`/dashboard/schedule?view=week&month=${date.slice(0,7)}&day=${date}`} aria-current={selected===date?"date":undefined} className={`min-h-20 min-w-0 space-y-2 rounded-lg border p-1.5 xl:min-h-32 xl:space-y-3 xl:p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected===date?"border-primary bg-primary-soft":"bg-card hover:bg-muted"}`}>
      <div className="text-center xl:text-left"><span className="block text-[10px] font-medium text-muted-foreground xl:text-xs">{new Intl.DateTimeFormat("en-CA",{timeZone:"UTC",weekday:"short"}).format(new Date(`${date}T12:00:00Z`))}</span><span className={`mt-1 block text-base font-semibold xl:text-lg ${date===agenda.todayDate?"text-primary":""}`}>{Number(date.slice(-2))}</span></div>
      <p className="text-center text-[10px] text-muted-foreground xl:hidden">{dayItems.length} posts</p><div className="hidden space-y-2 xl:block">{dayItems.slice(0,3).map(item=><div key={item.key} className="rounded-sm border bg-card px-2 py-1.5"><p className="text-[10px] font-medium text-primary">{formatScheduleTime(item.scheduledAt,agenda.timezone)}</p><p className="mt-0.5 truncate text-xs">{item.title||"Scheduled content"}</p></div>)}{dayItems.length>3&&<p className="text-[10px] text-muted-foreground">+{dayItems.length-3} more</p>}{!dayItems.length&&<p className="text-xs text-muted-foreground">Open day</p>}</div>
    </Link>;
  })}</div><section className="rounded-lg border bg-card"><header className="flex flex-wrap items-center justify-between gap-3 border-b p-4"><h2 className="font-semibold">{new Intl.DateTimeFormat("en-CA",{timeZone:"UTC",weekday:"long",month:"long",day:"numeric"}).format(new Date(`${selected}T12:00:00Z`))}</h2><Link className="inline-flex min-h-11 items-center text-sm text-primary underline" href={`/dashboard/schedule?view=week&month=${selected.slice(0,7)}&day=${selected}&plan=1`}>Plan this day</Link></header>{items.length?<ul className="divide-y">{items.map(item=><li key={item.key}><ScheduleAgendaItem item={item} timezone={agenda.timezone}/></li>)}</ul>:<p className="p-6 text-sm text-muted-foreground">No posts planned for this day.</p>}</section></div>;
}
