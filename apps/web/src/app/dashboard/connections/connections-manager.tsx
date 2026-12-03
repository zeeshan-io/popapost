"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Alert, Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label } from "@popapost/ui";
import { WHATSAPP_GROUP_METADATA_POLICY_VERSION } from "@popapost/core";
import type { ConnectionCard, ApprovedGroup, HeldPost } from "@/lib/connections/data";
import type { ConnectionResult } from "@/lib/connections/server";
import { createConnection, checkConnection, startConnection, removeConnection, fetchQr, fetchCode, fetchGroups, approveGroup, rescheduleHeldPost, cancelHeldPost, updateNumberLabel, enableGroupDiscovery } from "./actions";

const labels = { new: "Not paired", pairing: "Ready to pair", working: "Connected", offline: "Disconnected", failed: "Needs attention" };
const reasons: Record<string,string> = { sender_required: "Select and review a sender for this older schedule.", sender_changed: "Its original number was replaced or disconnected.", connection_unavailable: "The number was unavailable when delivery was due.", destination_unavailable: "Posting permission for a group is unavailable.", destination_unverified: "A group’s posting permission could not be verified." };
type Candidate={token:string;name:string;participantCount:number};
type Modal={kind:"add"|"replace"|"disconnect"|"rename"|"metadata";connection?:ConnectionCard}|{kind:"cancel";post:HeldPost};
type Activity={kind:"action"|"status"|"start"|"qr"|"code"|"groups";text:string;sender?:string};
type StatusResult=Awaited<ReturnType<typeof checkConnection>>;
function Spinner(){return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0 animate-spin motion-reduce:animate-none"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" className="opacity-25"/><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>;}
function ActionLabel({active,loading,children}:{active:boolean;loading:string;children:React.ReactNode}){return active?<span className="inline-flex items-center gap-2"><Spinner/>{loading}</span>:children;}
function ActionIcon({name}:{name:"groups"|"refresh"|"edit"|"reconnect"|"disconnect"|"check"|"plus"|"unavailable"}){
  const paths:Record<typeof name,React.ReactNode>={
    groups:<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/><circle cx="9" cy="7" r="4"/></>,
    refresh:<><path d="M20 7v5h-5M4 17v-5h5M6.1 6.1A8 8 0 0 1 20 12M4 12a8 8 0 0 0 13.9 5.9"/></>,
    edit:<><path d="m16 3 5 5M4 20l4-1L21 6a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/></>,
    reconnect:<><path d="M8 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-3M9 18h2M18 3v7h-7M18 10a6 6 0 0 0-10-4"/></>,
    disconnect:<><path d="M9 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4M16 7l5 5-5 5M21 12H9"/></>,
    check:<path d="m5 12 4 4L19 6"/>,plus:<path d="M12 5v14M5 12h14"/>,
    unavailable:<><circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0">{paths[name]}</svg>;
}
function ApprovedGroups({groups,label}:{groups:ApprovedGroup[];label:string}){
  if(!groups.length)return null;
  return <section className="space-y-3 rounded-md border border-primary/20 bg-primary-soft/25 p-4" aria-label={`Approved publishing groups for ${label}`}>
    <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold">Approved publishing groups</h3><span className="rounded-sm bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">{groups.length}</span></div>
    <ul className="flex flex-wrap gap-2" aria-label={`Approved groups for ${label}`}>
      {groups.map(group=><li key={group.id} className={`inline-flex max-w-full items-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium ${group.is_active?"border-primary/25 bg-primary-soft text-primary":"border-status-scheduled-text/20 bg-status-scheduled-bg text-status-scheduled-text"}`}>
        <ActionIcon name={group.is_active?"check":"unavailable"}/><span className="min-w-0 break-words">{group.name}</span><span className="sr-only">{group.is_active?" · Approved":""}</span>{!group.is_active&&<span className="text-xs font-normal">Unavailable</span>}
      </li>)}
    </ul>
    <p className="text-xs text-muted-foreground">Only approved, available groups can be selected in Schedule.</p>
  </section>;
}

export function ConnectionsManager({ connections, groups, held, timezone, canManage }: {
  connections:ConnectionCard[];groups:ApprovedGroup[];held:HeldPost[];timezone:string;canManage:boolean;
}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [activity,setActivity]=useState<Activity|null>(null);
  const [waiting,setWaiting]=useState(false);
  const busyRef=useRef(false);
  const statusRequests=useRef(new Map<string,Promise<StatusResult>>());
  const [observations,setObservations]=useState<Record<string,NonNullable<Extract<StatusResult,{success:true}>["observation"]>>>({});
  const displayedConnections=useMemo(()=>connections.map(connection=>{
    const observation=observations[connection.id];
    return connection.enabled&&observation&&(!connection.checked_at||Date.parse(observation.checkedAt)>=Date.parse(connection.checked_at))
      ?{...connection,state:observation.state,checked_at:observation.checkedAt,ever_working:connection.ever_working||observation.state==="working"}:connection;
  }),[connections,observations]);
  const [message,setMessage]=useState<{tone:"error"|"success"|"warning";text:string}|null>(null);
  const [modal,setModal]=useState<Modal|null>(null);
  const [label,setLabel]=useState("");const [accepted,setAccepted]=useState(false);const [dialogError,setDialogError]=useState("");
  const [phone,setPhone]=useState("");const [codeSender,setCodeSender]=useState<string|null>(null);
  const [secret,setSecret]=useState<{sender:string;kind:"qr"|"code";value:string}|null>(null);
  const [discovery,setDiscovery]=useState<{sender:string;groups:Candidate[]}|null>(null);
  const [query,setQuery]=useState("");
  const request=useRef<{id:string;label:string;replaces?:string}|null>(null);

  function begin(next:Activity){if(busyRef.current)return false;busyRef.current=true;setBusy(true);setActivity(next);setWaiting(false);return true;}
  function finish(){busyRef.current=false;setBusy(false);setActivity(null);}
  function active(kind:Activity["kind"],sender:string){return activity?.kind===kind&&activity.sender===sender;}
  const readStatus=useCallback(async(id:string)=>{
    let pending=statusRequests.current.get(id);
    if(!pending){pending=checkConnection(id);statusRequests.current.set(id,pending);}
    try{const result=await pending;if(result.success&&result.observation){const observation=result.observation;setObservations(current=>({...current,[id]:observation}));}return result;}
    finally{if(statusRequests.current.get(id)===pending)statusRequests.current.delete(id);}
  },[]);
  useEffect(()=>{if(!activity)return;const timer=setTimeout(()=>setWaiting(true),6000);return()=>clearTimeout(timer);},[activity]);
  useEffect(()=>{
    if(!secret)return;
    let stopped=false;
    let check:ReturnType<typeof setTimeout>;
    const expiry=setTimeout(()=>setSecret(null),20_000);
    async function poll(){
      if(!busyRef.current){try{await readStatus(secret!.sender);}catch{/* Keep the current state; the owner can retry manually. */}}
      if(!stopped)check=setTimeout(()=>void poll(),5000);
    }
    check=setTimeout(()=>void poll(),3000);
    return()=>{stopped=true;clearTimeout(expiry);clearTimeout(check);};
  },[secret,readStatus]);
  useEffect(()=>{
    if(secret&&displayedConnections.some(item=>item.id===secret.sender&&(!item.enabled||item.state==="working"))){setSecret(null);setPhone("");setCodeSender(null);}
  },[displayedConnections,secret]);
  useEffect(()=>{if(!discovery)return;const timer=setTimeout(()=>setDiscovery(null),5*60_000);return()=>clearTimeout(timer);},[discovery]);

  async function run(work:()=>Promise<ConnectionResult>,text:string,next:Activity={kind:"action",text:"Saving changes…"},refresh=true){
    if(!begin(next))return false;setMessage(null);setDialogError("");
    try{const result=await work();if(!result.success){setMessage({tone:"error",text:result.error});setDialogError(result.error);return false;}
      setMessage({tone:result.warning?"warning":"success",text:result.warning??text});if(refresh)router.refresh();return true;
    }catch{const text="The request could not be confirmed. Refresh and try again.";setMessage({tone:"error",text});setDialogError(text);return false;}
    finally{finish();}
  }
  function open(next:Modal){setSecret(null);setPhone("");setCodeSender(null);setModal(next);setLabel("connection" in next?next.connection?.label??"":"");setAccepted(false);setDialogError("");request.current=null;}
  async function confirm(event:React.FormEvent){
    event.preventDefault();if(!modal)return;
    let ok=false;
    if(modal.kind==="cancel")ok=await run(()=>cancelHeldPost(modal.post.id),"Post canceled. Its history is preserved.");
    else if(modal.kind==="metadata"&&modal.connection&&accepted)ok=await run(()=>enableGroupDiscovery(modal.connection!.id,WHATSAPP_GROUP_METADATA_POLICY_VERSION),"Group discovery enabled.");
    else if(modal.kind==="rename"&&modal.connection)ok=await run(()=>updateNumberLabel(modal.connection!.id,label,modal.connection!.label),"Number label updated.");
    else if(modal.kind==="disconnect"&&modal.connection)ok=await run(()=>removeConnection(modal.connection!.id),"Number disconnected. Its existing schedules need review.");
    else{
      const replaces=modal.kind==="replace"?modal.connection?.id:undefined;
      if(!request.current||request.current.label!==label||request.current.replaces!==replaces)request.current={id:crypto.randomUUID(),label,replaces};
      const input={...request.current,accepted,metadataPolicy:WHATSAPP_GROUP_METADATA_POLICY_VERSION};
      ok=await run(()=>createConnection(input),replaces?"A new connection was created. Pair it and approve its groups; old schedules stay with their original sender.":"Connection created. Pair the organization’s number below.");
    }
    if(ok){setModal(null);request.current=null;if(modal.kind!=="rename")setDiscovery(null);}
  }
  async function pairing(id:string,kind:"qr"|"code"){
    if(!begin({kind,sender:id,text:kind==="qr"?"Preparing your WhatsApp QR code…":"Requesting your pairing code…"}))return;setMessage(null);setSecret(null);const enteredPhone=phone;setPhone("");
    try{const result=kind==="qr"?await fetchQr(id):await fetchCode(id,enteredPhone);
      if(!result.success){setMessage({tone:"error",text:result.error});return;}
      if("data" in result)setSecret({sender:id,kind:"qr",value:result.data});
      else if("code" in result)setSecret({sender:id,kind:"code",value:result.code});
    }catch{setMessage({tone:"error",text:"Pairing data could not be loaded. Refresh the connection and try again."});}
    finally{finish();}
  }
  async function discover(id:string){
    if(!begin({kind:"groups",sender:id,text:"Fetching WhatsApp groups…"}))return;setMessage(null);setDiscovery(null);setQuery("");
    try{const result=await fetchGroups(id);if(!result.success){setMessage({tone:"error",text:result.error});return;}setDiscovery({sender:id,groups:result.groups});}
    catch{setMessage({tone:"error",text:"Groups could not be fetched. Try again."});}finally{finish();}
  }
  async function approve(id:string,token:string){if(await run(()=>approveGroup(id,token),"Group approved for this number."))setDiscovery(current=>current?{...current,groups:current.groups.filter(group=>group.token!==token)}:null);}

  return <div className="space-y-6">
    {activity&&<div role="status" aria-live="polite" className="flex items-start gap-3 rounded-md border bg-muted/30 p-4 text-sm"><span className="mt-0.5"><Spinner/></span><div><p className="font-medium">{activity.text}</p><p className="mt-1 text-xs text-muted-foreground">{waiting?"Still waiting for WhatsApp. Keep this page open; there’s no need to click again.":"This can take a few seconds."}</p></div></div>}
    {message&&<Alert className="break-words" tone={message.tone}>{message.text}</Alert>}
    {canManage?<div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">Use labels such as Main announcements or Youth programs. Keep phone numbers out of labels.</p>
      <Button size="mobile" disabled={busy} onClick={()=>open({kind:"add"})}>Add number</Button></div>
      :<Alert>The organization owner connects numbers and approves groups. You can choose an approved sender when creating a post.</Alert>}
    {!connections.length&&<section className="rounded-md border bg-card p-6"><h2 className="font-semibold">No connected numbers</h2><p className="mt-2 text-sm text-muted-foreground">{canManage?"Add an organization-owned WhatsApp number to get started.":"Ask the organization owner to connect a number."}</p></section>}
    {displayedConnections.map(connection=><section key={connection.id} className="space-y-4 rounded-md border bg-card p-4 sm:p-6" aria-label={`Connection ${connection.label}`} aria-busy={activity?.sender===connection.id}>
      <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="break-words text-lg font-semibold">{connection.label}</h2>
        <span className={`rounded-sm px-2 py-1 text-xs ${connection.enabled&&connection.state==="working"?"bg-primary-soft text-primary":"bg-status-scheduled-bg text-status-scheduled-text"}`}>
          {connection.enabled?labels[connection.state]:"Disabled · cleanup pending"}</span></div>
      {connection.enabled&&<p className="text-sm text-muted-foreground">{groups.filter(group=>group.sender_id===connection.id).length} approved groups · {connection.checked_at?`Last checked ${new Intl.DateTimeFormat("en-CA",{timeZone:timezone,dateStyle:"medium",timeStyle:"short"}).format(new Date(connection.checked_at))}`:"Status not checked yet"}</p>}
      {canManage&&<div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between" aria-label={`Actions for ${connection.label}`}>
        {connection.enabled?<>
          <div className="flex flex-wrap items-center gap-2">
          {!connection.group_metadata_accepted_at?<Button size="mobile" className="gap-2" disabled={busy} onClick={()=>open({kind:"metadata",connection})}><ActionIcon name="groups"/>Enable group discovery</Button>:connection.state==="working"&&<Button size="mobile" className="gap-2" disabled={busy} onClick={()=>void discover(connection.id)}><ActionLabel active={active("groups",connection.id)} loading="Fetching…"><ActionIcon name="groups"/>Fetch groups</ActionLabel></Button>}
          <Button variant="secondary" size="mobile" className="gap-2" disabled={busy} aria-busy={active("status",connection.id)} onClick={()=>void run(()=>readStatus(connection.id),"Connection status refreshed. Held posts remain paused.",{kind:"status",sender:connection.id,text:"Checking WhatsApp connection…"},false)}><ActionLabel active={active("status",connection.id)} loading="Checking…"><ActionIcon name="refresh"/>Refresh status</ActionLabel></Button>
          {connection.state!=="working"&&<Button variant="secondary" size="mobile" disabled={busy} onClick={()=>void run(()=>startConnection(connection.id),"Connection started. Refresh its status or pair it below.",{kind:"start",sender:connection.id,text:"Starting WhatsApp connection…"})}><ActionLabel active={active("start",connection.id)} loading="Starting…">Start / restart</ActionLabel></Button>}
          {!connection.ever_working&&connection.state!=="working"&&<>
            <Button size="mobile" disabled={busy} aria-busy={active("qr",connection.id)} onClick={()=>void pairing(connection.id,"qr")}><ActionLabel active={active("qr",connection.id)} loading="Preparing QR…">Show pairing QR</ActionLabel></Button>
            <Button variant="ghost" size="mobile" disabled={busy} onClick={()=>{setCodeSender(connection.id);setPhone("");setSecret(null);}}>Use pairing code</Button>
          </>}
          <Button variant="ghost" size="mobile" className="gap-2" disabled={busy} onClick={()=>open({kind:"rename",connection})}><ActionIcon name="edit"/>Edit label</Button>
          </div>
          <div className="flex flex-wrap gap-2 border-t pt-3 xl:shrink-0 xl:border-l xl:border-t-0 xl:pl-3 xl:pt-0">
          {connection.ever_working&&<Button variant="secondary" size="mobile" className="gap-2 border-status-scheduled-text/25 bg-status-scheduled-bg/40 text-status-scheduled-text hover:bg-status-scheduled-bg" disabled={busy} onClick={()=>open({kind:"replace",connection})}><ActionIcon name="reconnect"/>Reconnect / replace</Button>}
          <Button variant="secondary" size="mobile" className="gap-2 border-status-failed-text/25 text-status-failed-text hover:bg-status-failed-bg" disabled={busy} onClick={()=>open({kind:"disconnect",connection})}><ActionIcon name="disconnect"/>Disconnect</Button>
          </div>
        </>:<Button variant="secondary" size="mobile" disabled={busy} onClick={()=>void run(()=>removeConnection(connection.id),"Old session credentials deleted.")}>Retry cleanup</Button>}
      </div>}
      {connection.enabled&&<p className="text-xs text-muted-foreground">Group discovery uses a private cache of group names and membership details. Only approved groups enter your publishing list. Incoming conversations are not stored.</p>}
      {codeSender===connection.id&&<form className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-end" onSubmit={event=>{event.preventDefault();void pairing(connection.id,"code");}}>
        <div className="flex-1 space-y-2"><Label htmlFor={`phone-${connection.id}`}>Number with country code</Label><Input id={`phone-${connection.id}`} type="tel" autoComplete="off" inputMode="tel" className="min-h-11" required value={phone} disabled={busy} onChange={event=>setPhone(event.target.value)}/>
          <p className="text-xs text-muted-foreground">Used only to request this pairing code; not saved by Popapost.</p></div><Button type="submit" size="mobile" disabled={busy}><ActionLabel active={active("code",connection.id)} loading="Requesting…">Request code</ActionLabel></Button>
      </form>}
      {secret?.sender===connection.id&&<div className="space-y-3 rounded-md border p-4">
        <p className="text-sm">{secret.kind==="qr"?"On the phone, open WhatsApp → Linked devices → Link a device.":"Enter this code in WhatsApp’s linked-device flow."}</p>
        {secret.kind==="qr"?<Image src={`data:image/png;base64,${secret.value}`} alt="Private WhatsApp pairing QR" width={224} height={224} unoptimized/>:<output className="block text-2xl font-semibold tracking-widest">{secret.value}</output>}
        <p className="text-xs text-muted-foreground">Pairing data clears after 20 seconds. Refresh status after linking.</p><Button variant="ghost" size="mobile" onClick={()=>setSecret(null)}>Hide pairing data</Button>
      </div>}
      {connection.enabled&&<ApprovedGroups groups={groups.filter(group=>group.sender_id===connection.id)} label={connection.label}/>}
      {discovery?.sender===connection.id&&<div className="space-y-3 border-t pt-4">
        <Label htmlFor="group-search">Groups available to approve</Label><Input id="group-search" type="search" className="min-h-11" placeholder="Search groups" value={query} onChange={event=>setQuery(event.target.value)}/>
        <p className="text-xs text-muted-foreground">Selections expire after five minutes. Approving a group does not send a message.</p>
        <ul className="max-h-80 divide-y overflow-y-auto rounded-md border">{discovery.groups.filter(group=>group.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).slice(0,50).map(group=><li key={group.token} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3"><span className="rounded-md bg-muted p-2 text-muted-foreground"><ActionIcon name="groups"/></span><div className="min-w-0"><p className="break-words text-sm font-medium">{group.name}</p><p className="text-xs text-muted-foreground">{group.participantCount} {group.participantCount===1?"participant":"participants"}</p></div></div>
          <Button variant="secondary" size="mobile" className="shrink-0 gap-2 border-primary/25 bg-primary-soft/30 text-primary hover:bg-primary-soft" disabled={busy} aria-label={`Approve ${group.name}`} onClick={()=>void approve(connection.id,group.token)}><ActionIcon name="plus"/>Approve group</Button>
        </li>)}</ul>
        {!discovery.groups.length&&<p className="text-sm text-muted-foreground">No groups were returned. Confirm this number belongs to a group, then try again after syncing.</p>}
        <p className="text-xs text-muted-foreground">Showing up to 50 matches. Search to narrow the list.</p>
      </div>}
    </section>)}
    {canManage&&held.length>0&&<section className="overflow-hidden rounded-md border bg-card">
      <header className="space-y-1 border-b p-4"><h2 className="text-lg font-semibold">Posts needing review</h2><p className="text-sm text-muted-foreground">These posts will not resume automatically. Times use {timezone}. Showing up to 100 posts.</p></header>
      <ul className="divide-y">{held.map(post=><li key={post.id} className="space-y-3 p-4">
        <div><h3 className="break-words font-medium">{post.title||"Untitled post"}</h3><p className="mt-1 text-sm text-muted-foreground">{post.sender_label||"Sender not selected"} · {reasons[post.reason]??"Review this post before sending."}</p></div>
        {post.can_edit?<div className="flex flex-wrap gap-3"><Link className="inline-flex min-h-11 items-center text-sm text-primary underline" href={`/dashboard/posts/${post.id}/edit`}>Edit and review sender</Link><Button variant="ghost" size="mobile" disabled={busy} onClick={()=>open({kind:"cancel",post})}>Cancel post</Button></div>
          :<p className="text-xs text-muted-foreground">This post has immutable delivery records. It can only resume with its original number and unsubmitted destinations; review existing outcomes before creating a replacement post.</p>}
        <form className="flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={event=>{event.preventDefault();const value=new FormData(event.currentTarget).get("time");if(typeof value==="string")void run(()=>rescheduleHeldPost(post.id,value),"Post rescheduled after review.");}}>
          <div className="space-y-1"><Label htmlFor={`recover-${post.id}`}>New time with original sender</Label><Input id={`recover-${post.id}`} name="time" type="datetime-local" className="min-h-11" required disabled={busy}/></div><Button type="submit" variant="secondary" size="mobile" disabled={busy}>Reschedule after review</Button>
        </form>
      </li>)}</ul>
    </section>}
    <Dialog open={!!modal} onOpenChange={open=>{if(!open&&!busy)setModal(null);}}><DialogContent className="[&>button]:h-11 [&>button]:w-11">
      <DialogHeader className="pr-12"><DialogTitle>{modal?.kind==="metadata"?"Enable group discovery":modal?.kind==="rename"?"Edit number label":modal?.kind==="disconnect"?"Disconnect this number?":modal?.kind==="replace"?"Reconnect or replace this number":modal?.kind==="cancel"?"Cancel this post?":"Connect a WhatsApp number"}</DialogTitle>
        <DialogDescription>{modal?.kind==="metadata"?"Allow the private WhatsApp service to cache group names and membership details for this number. Incoming message history stays disabled.":modal?.kind==="rename"?"Change this number’s name in Popapost. Its pairing and schedules stay attached to this number.":modal?.kind==="disconnect"?"Delivery through this sender is disabled immediately. Existing posts keep their original sender and need review.":modal?.kind==="cancel"?"The post and its history are preserved. Cancellation is allowed before delivery processing starts.":"The organization owner must authorize this connection."}</DialogDescription></DialogHeader>
      <form className="mt-4 space-y-4" onSubmit={confirm}>
        {dialogError&&<Alert tone="error">{dialogError}</Alert>}
        {(modal?.kind==="add"||modal?.kind==="replace"||modal?.kind==="rename")&&<div className="space-y-2"><Label htmlFor="connection-label">Label this number</Label><Input id="connection-label" minLength={2} maxLength={80} required className="min-h-11" placeholder="Main announcements" value={label} onChange={event=>{setLabel(event.target.value);request.current=null;}} disabled={busy}/><p className="text-xs text-muted-foreground">Choose a name to identify this WhatsApp number, such as Main announcements.</p></div>}
        {(modal?.kind==="add"||modal?.kind==="replace")&&<>
          <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground" aria-label="WhatsApp connection policy">
            <p>Use an organization-owned number and phone that you are authorized to connect. Popapost uses an unofficial WhatsApp linked-device integration; WhatsApp may disconnect, restrict, or ban the account.</p>
            <p>Use it for expected, low-volume posts in groups where the organization has posting permission. Give participants an automation notice and a way to raise concerns or opt out.</p>
            <p>Incoming conversations are not retained. The private WhatsApp service caches group names and membership details until its session is deleted. Your publishing database saves only approved groups. Pairing data and entered numbers are transient.</p>
            <p>Linked-device credentials are retained by the private connection service. Disconnect pauses delivery immediately and deletes the live session when the service is reachable. Backup encryption and retention are part of the hosting setup.</p>
            <p>Reconnecting or replacing creates a fresh sender identity. Old schedules remain held for review and will never switch to another number automatically.</p>
          </div>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm"><Checkbox checked={accepted} disabled={busy} onCheckedChange={value=>setAccepted(value===true)} className="mt-1"/><span>I authorize this organization-owned connection and accept the policy above.</span></label>
        </>}
        {modal?.kind==="metadata"&&<label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm"><Checkbox checked={accepted} disabled={busy} onCheckedChange={value=>setAccepted(value===true)} className="mt-1"/><span>Allow private group metadata caching until this connection’s session is deleted. Incoming messages stay disabled.</span></label>}
        <div className="flex flex-wrap justify-end gap-3"><Button variant="secondary" type="button" size="mobile" disabled={busy} onClick={()=>setModal(null)}>Go back</Button>
          <Button type="submit" size="mobile" variant={modal?.kind==="disconnect"||modal?.kind==="cancel"?"destructive":"primary"} disabled={busy||((modal?.kind==="add"||modal?.kind==="replace"||modal?.kind==="metadata")&&!accepted)}>
            {busy?<span className="inline-flex items-center gap-2"><Spinner/>Please wait…</span>:modal?.kind==="metadata"?"Enable group discovery":modal?.kind==="rename"?"Save label":modal?.kind==="disconnect"?"Disconnect":modal?.kind==="cancel"?"Cancel post":modal?.kind==="replace"?"Create fresh connection":"Add connection"}</Button></div>
      </form>
    </DialogContent></Dialog>
  </div>;
}
