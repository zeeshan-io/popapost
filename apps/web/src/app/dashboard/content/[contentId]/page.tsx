import Link from "next/link";
import {Alert} from "@popapost/ui";
import {getContent} from "@/lib/content/data";
import {ContentForm} from "../_components/content-form";
export const dynamic="force-dynamic";
export default async function EditContentPage({params}:{params:Promise<{contentId:string}>}){const {contentId}=await params,result=await getContent(contentId);return <div className="mx-auto max-w-5xl space-y-6"><header className="space-y-3 border-b pb-6"><Link href="/dashboard/content" className="inline-flex min-h-11 items-center text-sm text-muted-foreground">← Content library</Link><h1 className="text-2xl font-semibold tracking-tight">Edit library content</h1><p className="text-sm text-muted-foreground">Update the library version. Existing scheduled messages keep their reviewed copy.</p></header>{result.success?<ContentForm key={contentId} id={contentId} item={result.item}/>:<Alert tone="error">{result.error}</Alert>}</div>;}
