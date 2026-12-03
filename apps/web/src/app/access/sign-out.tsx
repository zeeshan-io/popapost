"use client";
import {createClient} from "@/lib/supabase/client";
import {useRouter} from "next/navigation";
import {Button} from "@popapost/ui";
export function AccessSignOut(){const router=useRouter();return <Button variant="secondary" size="mobile" onClick={async()=>{await createClient().auth.signOut();router.push("/login");router.refresh();}}>Use another account</Button>;}
