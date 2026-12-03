import Link from "next/link";
import {ContentForm} from "../_components/content-form";
export default function NewContentPage(){return <div className="mx-auto max-w-5xl space-y-6"><header className="space-y-3 border-b pb-6"><Link href="/dashboard/content" className="inline-flex min-h-11 items-center text-sm text-muted-foreground">← Content library</Link><h1 className="text-2xl font-semibold tracking-tight">Add content</h1><p className="text-sm text-muted-foreground">Create a reusable program, event or update for your community.</p></header><ContentForm id={crypto.randomUUID()}/></div>;}
