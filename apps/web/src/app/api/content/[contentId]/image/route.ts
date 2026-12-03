import {detectPostImageMimeType,isUuid,POST_IMAGE_MAX_BYTES} from "@popapost/core";
import {getCurrentPostContext} from "@/lib/posts/context";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export async function GET(_request:Request,{params}:{params:Promise<{contentId:string}>}) {
  const {contentId}=await params;
  if(!isUuid(contentId))return new Response(null,{status:404,headers});
  const current=await getCurrentPostContext({requirePublishing:true});
  if(!current.success)return new Response(null,{status:404,headers});
  const item=await current.supabase.from("content_items").select("image_path").eq("id",contentId).eq("org_id",current.context.orgId).maybeSingle();
  const path=item.data?.image_path;
  if(item.error||!path||!path.startsWith(`${current.context.orgId}/`))return new Response(null,{status:404,headers});
  const image=await current.supabase.storage.from("post-media").download(path);
  if(image.error||!image.data||image.data.size>POST_IMAGE_MAX_BYTES)return new Response(null,{status:404,headers});
  const bytes=new Uint8Array(await image.data.arrayBuffer()),mimeType=detectPostImageMimeType(bytes);
  if(!mimeType)return new Response(null,{status:404,headers});
  return new Response(image.data,{headers:{...headers,"Content-Type":mimeType}});
}
