"use client";

import {useId,useRef,useState,type DragEvent} from "react";
import Image from "next/image";
import {Button,cn} from "@popapost/ui";

interface PosterPickerProps {
  file?:File;
  imageUrl?:string|null;
  hasPoster:boolean;
  disabled?:boolean;
  error?:string;
  onChoose:(file:File)=>void;
  onRemove:()=>void;
}

function ImageIcon({className}:{className?:string}) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m21 15-5-5L5 21M3 15l4-4 4 4"/></svg>;
}

function fileSize(bytes:number) {
  return bytes<1024*1024?`${Math.ceil(bytes/1024)} KB`:`${(bytes/(1024*1024)).toFixed(1).replace(/\.0$/,"")} MB`;
}

export function PosterPicker({file,imageUrl,hasPoster,disabled=false,error,onChoose,onRemove}:PosterPickerProps) {
  const id=useId(),input=useRef<HTMLInputElement>(null),dragDepth=useRef(0);
  const [dragging,setDragging]=useState(false),[failedUrl,setFailedUrl]=useState<string>();
  const dragActive=dragging&&!disabled,previewFailed=!!imageUrl&&failedUrl===imageUrl;
  const description=`${id}-hint${error?` ${id}-error`:""}`;

  function hasFiles(event:DragEvent<HTMLDivElement>) {return event.dataTransfer.types.includes("Files");}
  function drop(event:DragEvent<HTMLDivElement>) {
    if(!hasFiles(event))return;
    event.preventDefault();dragDepth.current=0;setDragging(false);
    const next=event.dataTransfer.files[0];
    if(next&&!disabled)onChoose(next);
  }

  return <div className="space-y-3" role="group" aria-label="Poster image upload" aria-busy={disabled}>
    <input ref={input} type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" aria-label="Content poster" aria-invalid={!!error} hidden disabled={disabled} onChange={event=>{const next=event.currentTarget.files?.[0];event.currentTarget.value="";if(next&&!disabled)onChoose(next);}}/>
    <div
      className={cn("rounded-md border p-4 transition-colors motion-reduce:transition-none",hasPoster?"bg-background":"border-dashed bg-background",dragActive&&"border-primary bg-primary-soft",disabled&&"opacity-60")}
      onDragEnter={event=>{if(!hasFiles(event))return;event.preventDefault();if(!disabled){dragDepth.current+=1;setDragging(true);}}}
      onDragLeave={event=>{if(!hasFiles(event))return;event.preventDefault();dragDepth.current=Math.max(0,dragDepth.current-1);if(!dragDepth.current)setDragging(false);}}
      onDragOver={event=>{if(hasFiles(event)){event.preventDefault();event.dataTransfer.dropEffect=disabled?"none":"copy";}}}
      onDrop={drop}
    >
      {hasPoster?<div className="grid min-w-0 grid-cols-[5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4">
        <div className="relative aspect-[3/4] overflow-hidden rounded-md border bg-muted sm:row-span-2">
          {imageUrl&&!previewFailed?<Image src={imageUrl} alt={file?"Selected poster preview":"Current poster preview"} fill unoptimized sizes="(min-width: 640px) 112px, 80px" className="object-contain" onError={()=>setFailedUrl(imageUrl)}/>:<div className="flex h-full flex-col items-center justify-center gap-2 px-2 text-center text-muted-foreground"><ImageIcon className="size-6"/><span className="text-[10px] leading-4">{previewFailed||!file?"Preview unavailable":"Preparing preview…"}</span></div>}
        </div>
        <div className="min-w-0 space-y-1">
            <p title={file?.name} className="line-clamp-2 break-all text-sm font-medium leading-5">{file?.name??"Current poster"}</p>
            <p className="text-xs leading-5 text-muted-foreground">{file?`${file.type==="image/png"?"PNG":"JPEG"} image · ${fileSize(file.size)}`:"Saved with this content."}</p>
            {file&&<p className="text-xs leading-5 text-muted-foreground">Ready to save</p>}
        </div>
          <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1">
            <Button type="button" variant="secondary" size="mobile" className="px-3 text-xs" disabled={disabled} aria-label="Replace poster image" aria-describedby={description} onClick={()=>input.current?.click()}>Replace</Button>
            <Button type="button" variant="ghost" size="mobile" className="px-3 text-xs" disabled={disabled} aria-label="Remove poster image" onClick={()=>{setDragging(false);dragDepth.current=0;onRemove();}}>Remove</Button>
          </div>
      </div>:<div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-10 items-center justify-center rounded-md bg-primary-soft text-primary"><ImageIcon className="size-6"/></span>
        <div className="space-y-1"><p className="text-sm font-medium">Add a poster or image</p><p className="text-xs leading-5 text-muted-foreground">JPEG or PNG · Up to 6 MB</p></div>
        <Button type="button" variant="secondary" size="mobile" className="w-full sm:w-auto" disabled={disabled} aria-describedby={description} onClick={()=>input.current?.click()}>Choose image</Button>
        <p className="hidden text-xs text-muted-foreground sm:block">Or drag one image here</p>
      </div>}
    </div>
    {error&&<p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
    <p id={`${id}-hint`} className="text-xs leading-5 text-muted-foreground" aria-live="polite">{dragActive?(hasPoster?"Drop the image to replace this poster.":"Drop the image to add it to your message."):hasPoster?"Replace or remove the image before saving. JPEG or PNG, up to 6 MB.":"No poster selected. You can send your message as text only."}</p>
  </div>;
}
