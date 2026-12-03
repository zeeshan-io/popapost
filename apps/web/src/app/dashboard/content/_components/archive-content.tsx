"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {Alert,Button,Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@popapost/ui";
import {archiveContentAction} from "../actions";
export function ArchiveContent({id,version,archived}:{id:string;version:string;archived:boolean}) {
  const router=useRouter();const[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function save(){setBusy(true);try{const result=await archiveContentAction(id,version,!archived);if(!result.success){setError(result.error);return;}setOpen(false);router.refresh();}catch{setError("The change could not be confirmed. Refresh and try again.");}finally{setBusy(false);}}
  return <><Button type="button" variant="ghost" size="mobile" onClick={()=>{setError("");setOpen(true);}}>{archived?"Restore":"Archive"}</Button>
    <Dialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}><DialogContent><DialogHeader><DialogTitle>{archived?"Restore this content?":"Archive this content?"}</DialogTitle><DialogDescription>{archived?"Make it available for new schedules again.":"Remove it from the active library. Existing scheduled messages will continue; cancel those separately in Schedule."}</DialogDescription></DialogHeader>{error&&<Alert tone="error">{error}</Alert>}<div className="mt-4 flex justify-end gap-3"><Button variant="secondary" size="mobile" disabled={busy} onClick={()=>setOpen(false)}>Go back</Button><Button size="mobile" disabled={busy} onClick={()=>void save()}>{busy?"Saving…":archived?"Restore content":"Archive content"}</Button></div></DialogContent></Dialog>
  </>;
}
