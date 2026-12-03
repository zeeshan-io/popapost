"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {Alert,Button,Input,Label} from "@popapost/ui";
import {isInvitationToken} from "@popapost/core";
import {activateAccount,inspectActivation} from "./actions";
type Invitation={email:string;role:string;organizationName:string;newAccount:boolean;expiresAt:string};
export function ActivationForm(){
 const token=useRef(""),router=useRouter();
 const [invitation,setInvitation]=useState<Invitation>(),[error,setError]=useState(""),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[confirmation,setConfirmation]=useState("");
 useEffect(()=>{let active=true;
  function consume(){const incoming=location.hash.slice(1);if(incoming)token.current=incoming;history.replaceState(history.state,"",location.pathname);const requestToken=token.current;
   setInvitation(undefined);setError("");setPassword("");setConfirmation("");
   if(!isInvitationToken(requestToken)){setLoading(false);setError("Open the complete private link shared by your inviter.");return;}
   setLoading(true);void inspectActivation(requestToken).then(result=>{if(!active||token.current!==requestToken)return;if(result.success)setInvitation(result.invitation);else setError(result.error);}).catch(()=>{if(active&&token.current===requestToken)setError("This invitation could not be checked.");}).finally(()=>{if(active&&token.current===requestToken)setLoading(false);});
  }
  consume();window.addEventListener("hashchange",consume);return()=>{active=false;window.removeEventListener("hashchange",consume);};
 },[]);
 async function submit(event:React.FormEvent){event.preventDefault();if(busy||!invitation)return;setError("");
  if(email.trim().toLowerCase()!==invitation.email){setError("Enter the email address shown in this invitation.");return;}
  if(invitation.newAccount&&password!==confirmation){setError("Passwords do not match.");return;}
  setBusy(true);try{const result=await activateAccount({token:token.current,email,password});if(!result.success)setError(result.error);else{token.current="";router.replace(result.next!);router.refresh();}}catch{setError("Activation could not be confirmed. Ask the inviter for a replacement link before trying again.");}finally{setBusy(false);}
 }
 return <div className="space-y-5"><header className="space-y-2"><h1 className="text-2xl font-semibold">{invitation?.newAccount?"Activate your account":"Accept your invitation"}</h1><p className="text-sm leading-6 text-muted-foreground">{loading?"Checking your invitation…":invitation?`${invitation.organizationName} · ${invitation.role==='developer'?'Developer':invitation.role==='owner'?'Owner':'Administrator'}`:"Ask your inviter for a new activation link."}</p></header>
 {error&&<Alert tone="error">{error}</Alert>}
 {invitation&&<form onSubmit={submit} className="space-y-4"><div className="rounded-md border bg-muted p-3"><p className="text-xs text-muted-foreground">Invited email</p><p className="mt-1 break-all text-sm font-medium">{invitation.email}</p></div><div className="space-y-2"><Label htmlFor="activation-email">Confirm your email address</Label><Input id="activation-email" type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} disabled={busy} className="min-h-11"/></div><div className="space-y-2"><Label htmlFor="activation-password">{invitation.newAccount?"Choose a password":"Your existing password"}</Label><Input id="activation-password" type="password" autoComplete={invitation.newAccount?"new-password":"current-password"} minLength={8} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy} className="min-h-11"/></div>{invitation.newAccount&&<div className="space-y-2"><Label htmlFor="activation-confirm">Confirm password</Label><Input id="activation-confirm" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={busy} className="min-h-11"/></div>}<p className="text-xs leading-5 text-muted-foreground">{invitation.newAccount?"This private invitation activates your account. Your password is not shared with the inviter.":"Use your existing account password. This link adds workspace access without changing your password."}</p><Button type="submit" size="mobile" disabled={busy} className="w-full">{busy?"Please wait…":invitation.newAccount?"Set password and activate":"Sign in and join"}</Button></form>}
 <Link href="/login" className="inline-flex min-h-11 items-center text-sm text-primary underline">Back to sign in</Link></div>;
}
