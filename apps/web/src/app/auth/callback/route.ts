import {createClient} from "@/lib/supabase/server";
import {NextResponse} from "next/server";
export async function GET(request:Request){
 const url=new URL(request.url),origin=process.env.POPAPOST_PUBLIC_ORIGIN||url.origin;
 const requested=url.searchParams.get("next")??"/dashboard";
 const next=["/dashboard","/invite","/reset-password"].includes(requested)?requested:"/dashboard";
 const code=url.searchParams.get("code"),hash=url.searchParams.get("token_hash"),type=url.searchParams.get("type");
 const supabase=await createClient();
 if(code){const result=await supabase.auth.exchangeCodeForSession(code);if(!result.error)return NextResponse.redirect(new URL(next,origin));}
 else if(hash&&["invite","recovery","signup","email"].includes(type??"")){
  const result=await supabase.auth.verifyOtp({token_hash:hash,type:type as "invite"|"recovery"|"signup"|"email"});
  if(!result.error)return NextResponse.redirect(new URL(next,origin));
 }else{
  // Admin invitation links can carry their session in a URL fragment. Browsers
  // retain it across this redirect; only the client completion page can read it.
  return NextResponse.redirect(new URL(`/auth/complete?next=${encodeURIComponent(next)}`,origin));
 }
 return NextResponse.redirect(new URL("/login?error=auth",origin));
}
