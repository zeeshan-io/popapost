import {buttonVariants,cn} from "@popapost/ui";
import Link from "next/link";
import type {ScheduleAgenda} from "@/lib/schedule/list-schedule";
import {formatScheduleMonth} from "./schedule-formatting";
export type ScheduleView="calendar"|"week"|"agenda";
function href(view:ScheduleView,month?:string,day?:string){const query=new URLSearchParams({view});if(month)query.set("month",month);if(day)query.set("day",day);return `/dashboard/schedule?${query}`;}
export function ScheduleControls({agenda,view,selectedDay}:{agenda:ScheduleAgenda;view:ScheduleView;selectedDay?:string}){
 const week=agenda.weekRange,anchor=selectedDay??(agenda.todayDate?.startsWith(agenda.monthRange.month)?agenda.todayDate:`${agenda.monthRange.month}-01`);
 const title=week?`${new Intl.DateTimeFormat("en-CA",{timeZone:"UTC",month:"short",day:"numeric"}).format(new Date(`${week.startDate}T12:00:00Z`))} – ${new Intl.DateTimeFormat("en-CA",{timeZone:"UTC",month:"short",day:"numeric",year:"numeric"}).format(new Date(`${week.endDate}T12:00:00Z`))}`:formatScheduleMonth(agenda.monthRange.month,agenda.timezone);
 return <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end"><div><h2 id="schedule-month-heading" className="text-xl font-semibold">{title}</h2><p className="mt-1 text-xs text-muted-foreground">All posting times in {agenda.timezone}</p></div><div className="flex flex-col gap-3 sm:flex-row sm:items-center">
  <nav aria-label="Schedule view" className="grid grid-cols-3 rounded-md border bg-card p-1">{(["calendar","week","agenda"] as const).map(option=><Link key={option} href={href(option,agenda.monthRange.month,option==="week"?anchor:selectedDay)} aria-current={view===option?"page":undefined} className={cn("flex min-h-11 items-center justify-center rounded-sm px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",view===option?"bg-primary-soft text-primary":"text-muted-foreground hover:bg-muted")}>{option==="calendar"?"Month":option==="week"?"Week":"Agenda"}</Link>)}</nav>
  <nav aria-label={week?"Schedule week":"Schedule month"} className="grid grid-cols-3 gap-2"><Link rel="prev" aria-label={week?"Previous week":"Previous month"} href={week?href(view,week.previousWeek.slice(0,7),week.previousWeek):href(view,agenda.monthRange.previousMonth)} className={buttonVariants({variant:"secondary",className:"min-h-11 px-3"})}>←</Link><Link href={href(view)} className={buttonVariants({variant:"secondary",className:"min-h-11 px-3"})}>Today</Link><Link rel="next" aria-label={week?"Next week":"Next month"} href={week?href(view,week.nextWeek.slice(0,7),week.nextWeek):href(view,agenda.monthRange.nextMonth)} className={buttonVariants({variant:"secondary",className:"min-h-11 px-3"})}>→</Link></nav>
 </div></div>;
}
