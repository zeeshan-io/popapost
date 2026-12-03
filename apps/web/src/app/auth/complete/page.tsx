"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {createClient} from "@/lib/supabase/client";
import {ProductBrand} from "@/components/product-brand";
export default function CompleteSignIn(){
 const router=useRouter(),started=useRef(false),[error,setError]=useState(false);
 useEffect(()=>{if(started.current)return;started.current=true;
  const fragment=new URLSearchParams(window.location.hash.slice(1)),token=fragment.get("access_token"),refresh=fragment.get("refresh_token");
  const requested=new URLSearchParams(window.location.search).get("next")??"/dashboard",next=["/dashboard","/invite","/reset-password"].includes(requested)?requested:"/dashboard";
  window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);
  if(!token||!refresh){setError(true);return;}
  void createClient().auth.setSession({access_token:token,refresh_token:refresh}).then(result=>{if(result.error)setError(true);else{router.replace(next);router.refresh();}}).catch(()=>setError(true));
 },[router]);
 return <main className="flex min-h-screen items-center justify-center p-6"><div className="max-w-sm space-y-4 text-center"><ProductBrand className="mx-auto"/><h1 className="text-xl font-semibold">{error?"This sign-in link could not be verified":"Completing sign-in…"}</h1>{error&&<><p className="text-sm text-muted-foreground">Open the latest invitation or request another sign-in link.</p><Link href="/login" className="text-sm text-primary underline">Return to sign in</Link></>}</div></main>;
}
