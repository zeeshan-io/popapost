import { detectPostImageMimeType,isUuid,POST_IMAGE_MAX_BYTES,validateBulkSchedule,validateContent,type BulkScheduleInput,type ContentInput } from "@popapost/core";
import { getCurrentPostContext } from "@/lib/posts/context";

export type ContentResult<T={}>={success:true}&T|{success:false;error:string;fieldErrors?:Record<string,string>};
export interface SaveContentInput extends ContentInput {id:string;requestId:string;expectedVersion:string|null;assetPostId:string|null;}
function failure(message?:string):{success:false;error:string} {
  return {success:false,error:message?.includes("content_changed")?"This content changed after you opened it. Refresh and review the latest version."
    :message?.includes("content_already_scheduled")?"This content is already scheduled for one of those group/time combinations. Review the calendar or choose another time."
    :message?.includes("schedule_must_be_future")?"One of the selected times has passed. Choose future times and review again."
    :message?.includes("publishing_")?"The chosen number or group is no longer available. Refresh and review your selection."
    :"The request could not be saved. Refresh and try again."};
}
export async function prepareContentAsset(key:string,mimeType:string):Promise<ContentResult<{assetPostId:string;imagePath:string;uploadToken?:string}>> {
  if(!isUuid(key)||!["image/jpeg","image/png"].includes(mimeType))return failure();
  const current=await getCurrentPostContext({requirePublishing:true});if(!current.success)return current;
  const prepared=await current.supabase.rpc("prepare_content_asset",{target_org:current.context.orgId,request_id:key,image_mime_type:mimeType});
  const asset=prepared.data?.[0] as {post_id:string;image_path:string}|undefined;
  if(prepared.error||!asset)return failure();
  const filename=asset.image_path.split("/").at(-1)!;
  const existing=await current.supabase.storage.from("post-media").list(`${current.context.orgId}/${asset.post_id}`,{search:filename,limit:1});
  if(existing.error)return failure();
  if(existing.data.some(object=>object.name===filename))return {success:true,assetPostId:asset.post_id,imagePath:asset.image_path};
  const upload=await current.supabase.storage.from("post-media").createSignedUploadUrl(asset.image_path,{upsert:false});
  return upload.error?failure():{success:true,assetPostId:asset.post_id,imagePath:asset.image_path,uploadToken:upload.data.token};
}
export async function saveContent(input:SaveContentInput):Promise<ContentResult<{id:string;updatedAt:string}>> {
  if(!input||!isUuid(input.id)||!isUuid(input.requestId)||(input.assetPostId!==null&&!isUuid(input.assetPostId)))return failure();
  const validation=validateContent(input);if(!validation.success)return {success:false,error:"Review the highlighted fields.",fieldErrors:validation.errors};
  const current=await getCurrentPostContext({requirePublishing:true});if(!current.success)return current;
  const {supabase,context}=current;
  let imagePath:string|null=null;
  if(input.assetPostId){
    const existing=await supabase.from("content_items").select("asset_post_id,image_path").eq("id",input.id).eq("org_id",context.orgId).maybeSingle();
    if(existing.error)return failure();
    if(existing.data?.asset_post_id===input.assetPostId)imagePath=existing.data.image_path;
    else{
      const asset=await supabase.from("posts").select("image_path").eq("id",input.assetPostId).eq("org_id",context.orgId).eq("created_by",context.userId).eq("status","draft").single();
      if(asset.error||!asset.data.image_path)return failure();
      imagePath=asset.data.image_path;
      const image=await supabase.storage.from("post-media").download(imagePath!);
      if(image.error||!image.data)return {success:false,error:"The image upload did not complete. Choose the poster again."};
      const bytes=new Uint8Array(await image.data.arrayBuffer());
      const mimeType=detectPostImageMimeType(bytes);
      if(bytes.length>POST_IMAGE_MAX_BYTES||!mimeType||!imagePath!.endsWith(mimeType==="image/png"?".png":".jpg"))return {success:false,error:"Choose a valid JPEG or PNG image, 6 MB or smaller.",fieldErrors:{image:"This file is not a valid JPEG or PNG."}};
    }
  }
  const result=await supabase.rpc("save_library_content",{target_org:context.orgId,target_id:input.id,request_id:input.requestId,expected_version:input.expectedVersion,
    content_title:validation.value.title,content_caption:validation.value.caption,content_category:validation.value.category,asset_id:input.assetPostId,asset_path:imagePath});
  const saved=result.data?.[0] as {content_id:string;content_updated_at:string}|undefined;
  return result.error||!saved?failure(result.error?.message):{success:true,id:saved.content_id,updatedAt:saved.content_updated_at};
}
export async function archiveContent(id:string,version:string,archived:boolean):Promise<ContentResult> {
  if(!isUuid(id)||typeof version!=="string"||typeof archived!=="boolean")return failure();
  const current=await getCurrentPostContext({requirePublishing:true});if(!current.success)return current;
  const result=await current.supabase.rpc("archive_library_content",{target_org:current.context.orgId,target_id:id,expected_version:version,archived});
  return result.error?failure(result.error.message):{success:true};
}
export async function scheduleContent(input:BulkScheduleInput):Promise<ContentResult<{batchId:string;occurrences:number;deliveries:number}>> {
  if(!input)return failure();
  const current=await getCurrentPostContext({requirePublishing:true});if(!current.success)return current;
  const validation=validateBulkSchedule(input,current.context.timezone);
  if(!validation.success)return {success:false,error:"Review the selected dates, times and groups.",fieldErrors:validation.errors};
  const result=await current.supabase.rpc("create_content_schedule",{target_org:current.context.orgId,request_id:input.requestId,target_content:input.contentId,
    expected_version:input.contentVersion,target_sender:input.senderId,target_channels:input.channelIds,target_times:validation.value.instants});
  const batch=result.data?.[0] as {batch_id:string;occurrence_count:number;destination_count:number}|undefined;
  return result.error||!batch?failure(result.error?.message):{success:true,batchId:batch.batch_id,occurrences:batch.occurrence_count,deliveries:batch.destination_count};
}
export async function cancelBatch(id:string):Promise<ContentResult<{canceled:number;retained:number}>> {
  if(!isUuid(id))return failure();
  const current=await getCurrentPostContext({requirePublishing:true});if(!current.success)return current;
  const result=await current.supabase.rpc("cancel_content_batch",{target_org:current.context.orgId,target_batch:id});
  const counts=result.data?.[0] as {canceled_count:number;retained_count:number}|undefined;
  return result.error||!counts?failure(result.error?.message):{success:true,canceled:counts.canceled_count,retained:counts.retained_count};
}
