"use server";
import { revalidatePath } from "next/cache";
import {prepareContentAsset,saveContent,archiveContent,scheduleContent,cancelBatch,type SaveContentInput} from "@/lib/content/mutations";
import {listContent} from "@/lib/content/data";
import type {BulkScheduleInput} from "@popapost/core";
function refresh(){for(const path of ["/dashboard/content","/dashboard/schedule","/dashboard/history"])revalidatePath(path);}
export async function prepareAsset(key:string,mimeType:string){return prepareContentAsset(key,mimeType);}
export async function saveContentAction(input:SaveContentInput){const result=await saveContent(input);if(result.success)refresh();return result;}
export async function archiveContentAction(id:string,version:string,archived:boolean){const result=await archiveContent(id,version,archived);if(result.success)refresh();return result;}
export async function searchContentAction(query:string){return listContent({query:typeof query==="string"?query:"",pageSize:30});}
export async function scheduleContentAction(input:BulkScheduleInput){const result=await scheduleContent(input);if(result.success)refresh();return result;}
export async function cancelBatchAction(id:string){const result=await cancelBatch(id);if(result.success)refresh();return result;}
