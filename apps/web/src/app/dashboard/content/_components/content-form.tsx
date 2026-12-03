"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {CONTENT_CATEGORIES,validateContent} from "@popapost/core";
import {Alert,Button,Input,Label,Textarea,buttonVariants} from "@popapost/ui";
import {MessagePreview} from "@/components/message-preview";
import {PosterPicker} from "@/components/poster-picker";
import {createClient} from "@/lib/supabase/client";
import type {ContentItem} from "@/lib/content/data";
import {validatePoster,posterUploadFailure} from "@/lib/content/poster-upload";
import {prepareAsset,saveContentAction} from "../actions";

export function ContentForm({id:initialId,item}:{id:string;item?:ContentItem}) {
  const router=useRouter();
  const [id]=useState(initialId),[title,setTitle]=useState(item?.title??""),[caption,setCaption]=useState(item?.caption??""),[category,setCategory]=useState(item?.category??"announcement");
  const [file,setFile]=useState<File>(),[keepImage,setKeepImage]=useState(!!item?.image_path),[preview,setPreview]=useState<string>();
  const [error,setError]=useState<string>(),[errors,setErrors]=useState<Record<string,string>>({}),[stage,setStage]=useState("");
  const [posterError,setPosterError]=useState<string>();
  const [rejectedReplacement,setRejectedReplacement]=useState(false);
  const alert=useRef<HTMLDivElement>(null);
  const submitting=useRef(false);
  const assetKey=useRef<string|null>(null),request=useRef<{fingerprint:string;id:string}|null>(null);
  useEffect(()=>{if(!file){setPreview(undefined);return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url);},[file]);
  function choose(next:File){
    setError(undefined);setErrors({});setPosterError(undefined);
    const problem=validatePoster(next);
    if(problem){setPosterError(problem);setRejectedReplacement(!!file||keepImage);return;}
    setRejectedReplacement(false);
    assetKey.current=null;request.current=null;setFile(next);setKeepImage(false);
  }
  function removePoster(){
    setFile(undefined);setKeepImage(false);setPosterError(undefined);setRejectedReplacement(false);assetKey.current=null;request.current=null;
  }
  async function submit(event:React.FormEvent){
    event.preventDefault();if(stage||submitting.current)return;
    const imageError=posterError??(file?validatePoster(file):null);
    if(imageError){setError(imageError);setPosterError(imageError);requestAnimationFrame(()=>alert.current?.focus());return;}
    const checked=validateContent({title,caption,category});
    if(!checked.success){setErrors(checked.errors);setError("Review the highlighted fields.");requestAnimationFrame(()=>alert.current?.focus());return;}
    submitting.current=true;setError(undefined);setErrors({});setStage("Saving content…");
    try{
      let assetPostId=keepImage?item?.asset_post_id??null:null;
      if(file){
        assetKey.current??=crypto.randomUUID();
        const prepared=await prepareAsset(assetKey.current,file.type);
        if(!prepared.success){setError(prepared.error);return;}
        assetPostId=prepared.assetPostId;
        if(prepared.uploadToken){
          setStage("Uploading poster…");
          const uploaded=await createClient().storage.from("post-media").uploadToSignedUrl(prepared.imagePath,prepared.uploadToken,file,{contentType:file.type,cacheControl:"3600"});
          if(uploaded.error){const problem=posterUploadFailure(uploaded.error,file);setError(problem.message);setRejectedReplacement(false);if(problem.needsNewFile)setPosterError(problem.message);requestAnimationFrame(()=>alert.current?.focus());return;}
        }
      }
      const fingerprint=JSON.stringify([title,caption,category,assetPostId]);
      if(!request.current||request.current.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
      const result=await saveContentAction({...checked.value,id,requestId:request.current.id,expectedVersion:item?.updated_at??null,assetPostId});
      if(!result.success){setErrors(result.fieldErrors??{});setError(result.error);if(result.fieldErrors?.image)setPosterError(result.fieldErrors.image);return;}
      router.push(`/dashboard/content?saved=1`);router.refresh();
    }catch{setError("The save could not be confirmed. Keep this page open and try again.");}
    finally{submitting.current=false;setStage("");}
  }
  return <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
    <div className="space-y-5">
      {error&&<div ref={alert} tabIndex={-1}><Alert tone="error">{error}</Alert></div>}
      <section className="space-y-4 rounded-lg border bg-card p-5 sm:p-6" aria-labelledby="content-poster-heading"><div className="space-y-2"><div className="flex items-center justify-between gap-3"><h2 id="content-poster-heading" className="font-semibold">Poster or image</h2><span className="rounded-sm bg-muted px-2 py-1 text-xs text-muted-foreground">Optional</span></div><p className="text-sm text-muted-foreground">Add an image to your WhatsApp message, or send text only.</p></div>
        <PosterPicker file={file} imageUrl={preview??(keepImage?item?.imageUrl:null)} hasPoster={!!file||keepImage} disabled={!!stage} error={posterError} onChoose={choose} onRemove={removePoster}/>
        {posterError&&(rejectedReplacement||(!file&&!keepImage))&&<Button type="button" variant="ghost" size="mobile" disabled={!!stage} onClick={()=>{if(rejectedReplacement){setPosterError(undefined);setError(undefined);setRejectedReplacement(false);}else{removePoster();setError(undefined);}}}>{rejectedReplacement?"Keep current poster":"Continue without an image"}</Button>}
      </section>
      <section className="space-y-4 rounded-lg border border-dashed bg-muted/60 p-5 sm:p-6" aria-labelledby="library-details-heading">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="library-details-heading" className="text-sm font-semibold">Library details</h2><span className="rounded-sm border bg-card px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Team only</span></div>
        <div className="space-y-2"><Label htmlFor="content-title">Internal name</Label><Input id="content-title" className="min-h-11 bg-card" value={title} onChange={e=>setTitle(e.target.value)} maxLength={120} required disabled={!!stage} placeholder="Friday reminder · December" aria-invalid={!!errors.title} aria-describedby="internal-name-help"/>{errors.title&&<p className="text-xs text-destructive">{errors.title}</p>}<p id="internal-name-help" className="text-xs leading-5 text-muted-foreground">A name to help your team find this item in Popapost. It is never included in the WhatsApp message.</p></div>
        <div className="space-y-2"><Label htmlFor="content-category">Library category</Label><select id="content-category" value={category} onChange={e=>setCategory(e.target.value as typeof category)} disabled={!!stage} className="min-h-11 w-full rounded-md border bg-card px-3 text-sm" aria-describedby="library-category-help">{CONTENT_CATEGORIES.map(value=><option key={value} value={value}>{value[0].toUpperCase()+value.slice(1)}</option>)}</select><p id="library-category-help" className="text-xs text-muted-foreground">Used to organize your library.</p></div>
      </section>
      <section className="space-y-4 rounded-lg border bg-card p-5 sm:p-6">
        <div><h2 className="font-semibold">Message to send</h2><p className="mt-1 text-sm text-muted-foreground">This text appears in WhatsApp with your optional poster.</p></div>
        <div className="space-y-2"><Label htmlFor="content-message">WhatsApp message</Label><Textarea id="content-message" className="min-h-48" value={caption} onChange={e=>setCaption(e.target.value)} maxLength={4096} required disabled={!!stage} placeholder="Write the message your group will receive…" aria-invalid={!!errors.caption}/><div className="flex justify-between gap-3 text-xs text-muted-foreground"><span>{errors.caption??"Line breaks are preserved."}</span><span>{caption.length.toLocaleString()} / 4,096</span></div></div>
      </section>
      <p className="text-xs leading-5 text-muted-foreground">Existing scheduled messages keep their reviewed version when you edit this content.</p>
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" size="mobile" disabled={!!stage}>{stage||(item?"Save changes":"Save to library")}</Button><Link href="/dashboard/content" className={buttonVariants({variant:"secondary",className:"min-h-11"})}>Cancel</Link></div>
    </div>
    <div className="lg:sticky lg:top-6 lg:self-start"><MessagePreview caption={caption} imageUrl={preview??(keepImage?item?.imageUrl:null)}/></div>
  </form>;
}
