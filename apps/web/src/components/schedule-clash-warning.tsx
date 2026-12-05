'use client';
import {Alert,Checkbox} from '@popapost/ui';
import type {ScheduleClash} from '@popapost/core';
import {useEffect,useRef} from 'react';
import {scheduleClashFingerprint} from '@popapost/core';

export function ScheduleClashWarning({clashes,timezone,acknowledged,onAcknowledge,disabled=false}:{
  clashes:ScheduleClash[];timezone:string;acknowledged:boolean;onAcknowledge:(value:boolean)=>void;disabled?:boolean;
}){
  const warning=useRef<HTMLDivElement>(null),fingerprint=scheduleClashFingerprint(clashes);
  useEffect(()=>{if(clashes.length)warning.current?.focus();},[fingerprint]);
  if(!clashes.length)return null;
  const format=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  return <Alert ref={warning} tabIndex={-1} tone="warning" role="alert" className="space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-ring">
    <p className="font-semibold">Another post is scheduled for the same group and time</p>
    <p>The check includes every WhatsApp number in this workspace. Change the time or confirm that you want both posts to go out.</p>
    <ul className="max-h-64 space-y-3 overflow-y-auto" aria-label="Clashing posts">{clashes.map((clash,index)=><li key={`${clash.postId}-${clash.scheduledAt}-${index}`} className="rounded-md border border-current/20 bg-card p-3 text-foreground">
      <p className="break-words font-semibold">{clash.title}</p>
      <p className="mt-1 break-words">Group: {clash.groupName}</p>
      <p className="break-words">WhatsApp number: {clash.senderLabel}</p>
      <p className="mt-1">{format.format(new Date(clash.scheduledAt))} · {timezone}</p>
    </li>)}</ul>
    <label className="flex min-h-11 cursor-pointer items-center gap-3"><Checkbox checked={acknowledged} disabled={disabled} onCheckedChange={value=>onAcknowledge(value===true)}/><span>I understand the clash and want to schedule anyway.</span></label>
  </Alert>;
}
