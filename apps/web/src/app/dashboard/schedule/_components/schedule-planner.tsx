"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {getScheduleCalendarDays,validateBulkSchedule,type BulkScheduleInput,type WhatsAppSenderOption,type ScheduleClash,scheduleClashFingerprint} from "@popapost/core";
import {Alert,Button,Checkbox,Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,Input,Label,cn} from "@popapost/ui";
import type {ContentItem} from "@/lib/content/data";
import type {PublishingChannelOption} from "@/lib/posts/types";
import {MessagePreview} from "@/components/message-preview";
import {WhatsAppSenderPicker} from "@/components/whatsapp-sender-picker";
import {searchContentAction,scheduleContentAction} from "../../content/actions";

import {checkScheduleClashesAction} from "../actions";
import {ScheduleClashWarning} from "@/components/schedule-clash-warning";

const weekdays=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
export function SchedulePlanner({content,senders,channels,timezone,month:initialMonth,todayDate,initialContentId,initialDay,initialOpen=false}:{
  content:ContentItem[];senders:WhatsAppSenderOption[];channels:PublishingChannelOption[];timezone:string;month:string;todayDate:string;initialContentId?:string;initialDay?:string;initialOpen?:boolean;
}) {
  const router=useRouter();const[open,setOpen]=useState(initialOpen),[month,setMonth]=useState(initialMonth);
  const[selected,setSelected]=useState<ContentItem|null>(()=>content.find(item=>item.id===initialContentId)??null);
  const[search,setSearch]=useState(""),[choices,setChoices]=useState(content),[searching,setSearching]=useState(false);
  const[senderId,setSenderId]=useState(""),[groups,setGroups]=useState<string[]>([]),[dates,setDates]=useState<string[]>(initialDay&&initialDay>=todayDate?[initialDay]:[]);
  const[times,setTimes]=useState(["18:00"]),[overrides,setOverrides]=useState<Record<string,string[]>>({});
  const[review,setReview]=useState<BulkScheduleInput|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[saved,setSaved]=useState<{occurrences:number;deliveries:number}|null>(null);
  const [clashes,setClashes]=useState<ScheduleClash[]>([]),[acknowledged,setAcknowledged]=useState(false);
  const searchVersion=useRef(0),dialogRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(initialOpen){setOpen(true);if(initialDay&&initialDay>=todayDate){setDates([initialDay]);setMonth(initialDay.slice(0,7));}if(initialContentId){const item=content.find(value=>value.id===initialContentId);if(item)setSelected(item);}}},[initialOpen,initialDay,initialContentId]);
  useEffect(()=>{dialogRef.current?.scrollTo({top:0});},[review,saved]);
  useEffect(()=>{
    if(!open)return;const version=++searchVersion.current;
    const timer=setTimeout(()=>{setSearching(true);void searchContentAction(search).then(result=>{
      if(version===searchVersion.current){if(result.success)setChoices(result.items);else setError(result.error);}
    }).catch(()=>{if(version===searchVersion.current)setError("Content search is unavailable. Try again.");}).finally(()=>{if(version===searchVersion.current)setSearching(false);});},300);
    return()=>{clearTimeout(timer);searchVersion.current++;};
  },[search,open]);
  const visibleGroups=channels.filter(group=>group.senderId===senderId),days=getScheduleCalendarDays(month)??[];
  const sortedDates=[...dates].sort();
  function selectDate(date:string){setDates(current=>current.includes(date)?current.filter(value=>value!==date):[...current,date]);setError("");}
  function selectWeekday(index:number){const matching=days.filter((day,dayIndex)=>day.isCurrentMonth&&day.date>todayDate&&dayIndex%7===index).map(day=>day.date);setDates(current=>[...new Set([...current,...matching])]);setError("");}
  function customTime(date:string,index:number,value:string){setOverrides(current=>({...current,[date]:(current[date]??times).map((time,i)=>i===index?value:time)}));}
  async function beginReview(){
    if(busy)return;
    if(!selected){setError("Choose content from your library first.");return;}
    const input:BulkScheduleInput={requestId:crypto.randomUUID(),contentId:selected.id,contentVersion:selected.updated_at,senderId,channelIds:groups,
      slots:sortedDates.flatMap(date=>(overrides[date]??times).map(time=>({date,time})))};
    const validated=validateBulkSchedule(input,timezone);
    if(!validated.success){setError(Object.values(validated.errors).join(" "));return;}
    setError("");setBusy(true);setClashes([]);setAcknowledged(false);
    try{const checked=await checkScheduleClashesAction({...input,excludeBatchId:input.requestId});
      if(!checked.success){setError(checked.error);return;}
      setClashes(checked.clashes);setReview(input);
    }catch{setError("Schedule clashes could not be checked. Try again before saving.");}finally{setBusy(false);}
  }
  async function confirm(){if(!review||busy)return;setBusy(true);setError("");
    try{const checked=await checkScheduleClashesAction({...review,excludeBatchId:review.requestId});
      if(!checked.success){setError(checked.error);return;}
      if(checked.clashes.length&&(!acknowledged||scheduleClashFingerprint(checked.clashes)!==scheduleClashFingerprint(clashes))){setClashes(checked.clashes);setAcknowledged(false);return;}
      const result=await scheduleContentAction(review);if(!result.success){setError(result.error);return;}setSaved({occurrences:result.occurrences,deliveries:result.deliveries});router.refresh();}
    catch{setError("The save could not be confirmed. Keep this review open and try again; it will not create the same batch twice.");}finally{setBusy(false);}
  }
  function finish(){
    setOpen(false);const url=new URL(window.location.href);url.searchParams.delete("plan");url.searchParams.delete("content");
    if(saved&&review){url.searchParams.set("view","calendar");url.searchParams.set("month",review.slots[0]?.date.slice(0,7)??month);url.searchParams.set("day",review.slots[0]?.date??todayDate);}
    router.replace(`${url.pathname}?${url.searchParams}`);setReview(null);setSaved(null);setClashes([]);setAcknowledged(false);setDates([]);setOverrides({});setGroups([]);setError("");
  }
  return <><Button size="mobile" onClick={()=>{setError("");setOpen(true);}}>＋ Plan schedule</Button>
    <Dialog open={open} onOpenChange={value=>{if(!busy){if(!value)finish();else setOpen(true);}}}><DialogContent ref={dialogRef} className="max-h-[94dvh] w-[calc(100%-1rem)] max-w-6xl overflow-y-auto p-0 [&>button]:right-4 [&>button]:top-4 [&>button]:size-11">
      <div className="border-b bg-card p-5 pr-16 sm:px-7"><DialogHeader><DialogTitle>{saved?"Your schedule is ready":review?"Review your schedule":"Plan your schedule"}</DialogTitle><DialogDescription>{saved?"Your reviewed content is saved for the selected dates.":review?"Confirm the content, number, groups and every posting time.":"Choose content once. Set a week, a month or a few selected dates."}</DialogDescription></DialogHeader></div>
      <div className="space-y-5 p-4 sm:p-7">
        {error&&<Alert tone="error">{error}</Alert>}
        {saved?<div className="space-y-5 py-8 text-center"><div className="mx-auto flex size-14 items-center justify-center rounded-lg bg-primary-soft text-2xl text-primary">✓</div><h2 className="text-xl font-semibold">{saved.occurrences} {saved.occurrences===1?"post":"posts"} scheduled</h2><p className="text-sm text-muted-foreground">{saved.deliveries} group deliveries · {timezone}</p><Button size="mobile" onClick={finish}>View schedule</Button></div>:review&&selected?<>
          <ScheduleClashWarning clashes={clashes} timezone={timezone} acknowledged={acknowledged} onAcknowledge={setAcknowledged} disabled={busy}/>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"><MessagePreview imageUrl={selected.imageUrl} caption={selected.caption}/><section className="space-y-5">
            <div className="rounded-lg border bg-primary-soft p-5"><p className="text-xs font-semibold uppercase tracking-wide text-primary">{selected.category}</p><h2 className="mt-1 text-lg font-semibold">{selected.title}</h2><dl className="mt-4 grid grid-cols-2 gap-4 text-sm"><div><dt className="text-xs text-muted-foreground">Send from</dt><dd className="mt-1 font-medium">{senders.find(s=>s.id===review.senderId)?.label}</dd></div><div><dt className="text-xs text-muted-foreground">Total deliveries</dt><dd className="mt-1 font-medium">{review.slots.length} posts × {review.channelIds.length} groups = {review.slots.length*review.channelIds.length}</dd></div></dl><p className="mt-4 break-words text-sm text-muted-foreground">{channels.filter(c=>review.channelIds.includes(c.id)).map(c=>c.name).join(" · ")}</p></div>
            <div><h3 className="mb-2 text-sm font-semibold">Posting times · {timezone}</h3><ol className="max-h-72 divide-y overflow-y-auto rounded-lg border">{review.slots.map(slot=><li key={`${slot.date}-${slot.time}`} className="flex justify-between gap-4 bg-card px-4 py-3 text-sm"><span>{new Intl.DateTimeFormat("en-CA",{timeZone:"UTC",weekday:"short",month:"short",day:"numeric",year:"numeric"}).format(new Date(`${slot.date}T12:00:00Z`))}</span><time className="font-medium">{slot.time}</time></li>)}</ol></div>
            <p className="text-xs leading-5 text-muted-foreground">Each post keeps this content version and sender. Later library edits do not change this reviewed schedule.</p>
          </section></div><div className="flex flex-wrap justify-between gap-3 border-t pt-5"><Button variant="secondary" size="mobile" disabled={busy} onClick={()=>{setReview(null);setError("");}}>Back to planning</Button><Button size="mobile" disabled={busy||(clashes.length>0&&!acknowledged)} onClick={()=>void confirm()}>{busy?"Saving schedule…":`Confirm ${review.slots.length} ${review.slots.length===1?"post":"posts"}`}</Button></div>
        </>:<fieldset disabled={busy} className="min-w-0 space-y-5">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div className="space-y-5">
              <section className="space-y-3 rounded-lg border bg-card p-4"><h2 className="font-semibold"><span className="mr-2 text-primary">1</span> Choose content</h2><Input type="search" aria-label="Find content" placeholder="Search your content library…" className="min-h-11" value={search} onChange={e=>setSearch(e.target.value)}/>
                {selected&&<div className="rounded-md border border-primary bg-primary-soft px-3 py-2"><p className="text-xs text-primary">Selected content</p><p className="mt-1 break-words text-sm font-semibold">{selected.title}</p></div>}
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1" aria-label="Content choices">{choices.map(item=><button key={item.id} type="button" aria-label={`Choose ${item.title}`} aria-pressed={selected?.id===item.id} onClick={()=>{setSelected(item);setError("");}} className={cn("flex min-h-16 w-full items-center gap-3 rounded-md border p-2 text-left hover:bg-muted",selected?.id===item.id&&"border-primary bg-primary-soft")}><span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-muted text-primary">{item.imageUrl?<Image src={item.imageUrl} fill unoptimized alt="" className="object-contain"/>:"Aa"}</span><span className="min-w-0"><span className="block truncate text-sm font-medium">{item.title}</span><span className="text-xs capitalize text-muted-foreground">{item.category} · {item.image_path?"Poster":"Text"}</span></span>{selected?.id===item.id&&<span className="ml-auto text-primary">✓</span>}</button>)}</div>
                <p className="text-xs text-muted-foreground">{searching?"Finding content…":choices.length?"Showing up to 30 matching items.":"No saved content matches this search."} <Link className="text-primary underline" href="/dashboard/content/new">Add content</Link></p>
              </section>
              <section className="space-y-3"><h2 className="font-semibold"><span className="mr-2 text-primary">2</span> Choose number and groups</h2><WhatsAppSenderPicker value={senderId} options={senders} disabled={busy} onChange={value=>{setSenderId(value);setGroups([]);}}/>
                <div className="rounded-lg border bg-card"><div className="flex items-center justify-between gap-2 border-b p-3"><p className="text-xs font-medium text-muted-foreground">{groups.length} groups selected</p><Button variant="ghost" size="mobile" disabled={!visibleGroups.length} onClick={()=>setGroups(groups.length===visibleGroups.length?[]:visibleGroups.map(group=>group.id))}>{groups.length===visibleGroups.length&&groups.length?"Clear":"Select all"}</Button></div><div className="max-h-56 divide-y overflow-y-auto">{visibleGroups.map(group=><label key={group.id} className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2"><Checkbox checked={groups.includes(group.id)} onCheckedChange={checked=>setGroups(current=>checked===true?[...current,group.id]:current.filter(id=>id!==group.id))}/><span className="break-words text-sm">{group.name}</span></label>)}</div>{!visibleGroups.length&&<p className="p-4 text-sm text-muted-foreground">{senderId?"This number has no approved groups yet.":"Choose a number to see its approved groups."} <Link href="/dashboard/connections" className="text-primary underline">Manage numbers</Link></p>}</div>
              </section>
            </div>
            <div className="space-y-5">
              <section className="space-y-4 rounded-lg border bg-card p-3 sm:p-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold"><span className="mr-2 text-primary">3</span> Select posting dates</h2><div><Label htmlFor="planning-month" className="sr-only">Planning month</Label><Input id="planning-month" type="month" className="min-h-11" value={month} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value);}}/></div></div>
                <div className="flex flex-wrap gap-2"><Button variant="secondary" size="mobile" onClick={()=>setDates(current=>[...new Set([...current,...days.filter(day=>day.isCurrentMonth&&day.date>todayDate).map(day=>day.date)])])}>All future dates</Button><Button variant="ghost" size="mobile" onClick={()=>{setDates([]);setOverrides({});}}>Clear dates</Button></div>
                <div className="grid grid-cols-7 gap-0 sm:gap-1" role="group" aria-label="Select posting dates">{weekdays.map((day,index)=><button key={day} type="button" className="min-h-11 rounded-sm text-xs font-medium text-muted-foreground hover:bg-primary-soft hover:text-primary" aria-label={`Select all ${day} dates in this month`} onClick={()=>selectWeekday(index)}>{day}</button>)}{days.map(day=><button key={day.date} type="button" disabled={!day.isCurrentMonth||day.date<todayDate} aria-label={`Post on ${day.date}`} aria-pressed={dates.includes(day.date)} onClick={()=>selectDate(day.date)} className={cn("relative flex aspect-square min-h-11 items-center justify-center rounded-md border text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:border-transparent disabled:text-muted-foreground/40",dates.includes(day.date)?"border-primary bg-primary-soft font-semibold text-primary":"border-transparent hover:border-input hover:bg-muted",day.date===todayDate&&"ring-1 ring-inset ring-primary")}><span>{day.dayOfMonth}</span>{dates.includes(day.date)&&<span className="absolute bottom-0.5 right-1 text-[9px]" aria-hidden="true">✓</span>}</button>)}</div>
                <p className="text-xs text-muted-foreground">{dates.length} {dates.length===1?"date":"dates"} selected. Click a weekday above to select all of its dates.</p>
              </section>
              <section className="space-y-4 rounded-lg border bg-card p-4"><div><h2 className="font-semibold"><span className="mr-2 text-primary">4</span> Set posting times</h2><p className="mt-1 text-xs text-muted-foreground">All times use {timezone}. Shared times apply unless a date has custom times.</p></div>
                <div className="flex flex-wrap items-end gap-2">{times.map((time,index)=><div key={index} className="space-y-1"><Label htmlFor={`shared-time-${index}`}>{index?`Time ${index+1}`:"Shared time"}</Label><div className="flex gap-1"><Input id={`shared-time-${index}`} type="time" className="min-h-11 w-32" value={time} onChange={e=>setTimes(current=>current.map((value,i)=>i===index?e.target.value:value))}/>{times.length>1&&<Button variant="ghost" size="mobile" aria-label={`Remove shared time ${index+1}`} onClick={()=>setTimes(current=>current.filter((_,i)=>i!==index))}>×</Button>}</div></div>)}{times.length<3&&<Button variant="secondary" size="mobile" onClick={()=>setTimes(current=>[...current,""])}>＋ Add time</Button>}</div>
                {!!dates.length&&<details className="rounded-md border"><summary className="cursor-pointer px-3 py-3 text-sm font-medium">Adjust individual dates <span className="font-normal text-muted-foreground">· Optional</span></summary><div className="max-h-72 divide-y overflow-y-auto border-t">{sortedDates.map(date=><div key={date} className="space-y-2 p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium">{date}{overrides[date]?" · Custom":""}</p><button type="button" className="min-h-9 px-2 text-xs text-primary underline" onClick={()=>setDates(current=>current.filter(value=>value!==date))}>Remove date</button></div><div className="flex flex-wrap items-center gap-2">{(overrides[date]??times).map((time,index)=><Input key={index} type="time" className="min-h-11 w-32" aria-label={`Posting time ${index+1} on ${date}`} value={time} onChange={e=>customTime(date,index,e.target.value)}/>)}{(overrides[date]??times).length<3&&<Button variant="ghost" size="mobile" onClick={()=>setOverrides(current=>({...current,[date]:[...(current[date]??times),""]}))}>＋ Time</Button>}{overrides[date]&&<button type="button" className="min-h-11 text-xs text-primary underline" onClick={()=>setOverrides(current=>{const next={...current};delete next[date];return next;})}>Use shared times</button>}</div></div>)}</div></details>}
              </section>
            </div>
          </div><div className="flex flex-wrap items-center justify-between gap-3 border-t pt-5"><p className="text-sm text-muted-foreground">{sortedDates.reduce((count,date)=>count+(overrides[date]??times).length,0)} posts · {groups.length} {groups.length===1?"group":"groups"}</p><Button size="mobile" disabled={busy} onClick={()=>void beginReview()}>{busy?"Checking for clashes…":"Review schedule →"}</Button></div>
        </fieldset>}
      </div>
    </DialogContent></Dialog>
  </>;
}
