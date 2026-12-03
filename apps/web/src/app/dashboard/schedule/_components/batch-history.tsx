"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {Alert,Button,Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@popapost/ui";
import type {ScheduleBatch} from "@/lib/content/data";
import {cancelBatchAction} from "../../content/actions";
export function BatchHistory({batches,timezone}:{batches:ScheduleBatch[];timezone:string}) {
  const router=useRouter(),[chosen,setChosen]=useState<ScheduleBatch|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  async function cancel(){if(!chosen||busy)return;setBusy(true);setError("");try{const result=await cancelBatchAction(chosen.id);if(!result.success){setError(result.error);return;}setNotice(`${result.canceled} unprocessed posts canceled. ${result.retained} processed posts retained.`);setChosen(null);router.refresh();}catch{setError("Cancellation could not be confirmed. Refresh and review the batch.");}finally{setBusy(false);}}
  if(!batches.length)return null;
  return <><section className="space-y-3">{notice&&<Alert tone="success">{notice}</Alert>}<details className="rounded-lg border bg-card"><summary className="cursor-pointer p-4 text-sm font-medium">Recent schedule batches <span className="font-normal text-muted-foreground">· Showing up to 12</span></summary><ul className="divide-y border-t">{batches.map(batch=><li key={batch.id} className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"><div><p className="break-words text-sm font-medium">{batch.content?.title??"Saved content"}</p><p className="mt-1 text-xs text-muted-foreground">{batch.sender?.label??"Original sender"} · {batch.occurrence_count} posts · {batch.destination_count} group deliveries · {new Intl.DateTimeFormat("en-CA",{timeZone:timezone,dateStyle:"medium"}).format(new Date(batch.created_at))}</p></div><Button variant="ghost" size="mobile" onClick={()=>{setError("");setChosen(batch);}}>Cancel remaining</Button></li>)}</ul></details></section>
    <Dialog open={!!chosen} onOpenChange={open=>{if(!open&&!busy)setChosen(null);}}><DialogContent><DialogHeader><DialogTitle>Cancel remaining posts?</DialogTitle><DialogDescription>Cancel this batch’s posts that have not started processing. Submitted messages and their history are preserved.</DialogDescription></DialogHeader>{error&&<Alert tone="error">{error}</Alert>}<div className="mt-4 flex justify-end gap-3"><Button variant="secondary" size="mobile" disabled={busy} onClick={()=>setChosen(null)}>Go back</Button><Button variant="destructive" size="mobile" disabled={busy} onClick={()=>void cancel()}>{busy?"Canceling…":"Cancel remaining posts"}</Button></div></DialogContent></Dialog>
  </>;
}
