import "server-only";
import {createClient} from "@/lib/supabase/server";
export async function accessBroker(input:Record<string,unknown>,authenticated=false){
 const supabase=await createClient();
 const headers:Record<string,string>={"Content-Type":"application/json",apikey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!};
 if(authenticated){
  const user=await supabase.auth.getUser();if(!user.data.user)return {success:false,error:"Sign in first."};
  const {data:{session}}=await supabase.auth.getSession();if(!session)return {success:false,error:"Sign in first."};
  headers.Authorization=`Bearer ${session.access_token}`;
 }
 try{
  const response=await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/manage-access`,{method:"POST",headers,body:JSON.stringify(input),cache:"no-store",signal:AbortSignal.timeout(30000)});
  const result=await response.json();
  if(!response.ok||!result.success)return {success:false,error:result.error??"The access request could not be completed."};
  return result;
 }catch{return {success:false,error:"The access service is unavailable. Try again later."};}
}
