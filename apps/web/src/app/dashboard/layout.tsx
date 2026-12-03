import {currentTenant} from "@/lib/tenant";
import {getCurrentPostContext} from "@/lib/posts/context";
import { redirect } from "next/navigation";
import { Sidebar } from "./sidebar";
import type {CSSProperties} from "react";
import {resolveBranding,BRAND_PRESETS} from "@/lib/branding";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const current=await getCurrentPostContext();
  if(!current.success)redirect((await currentTenant()).kind==="unbound"?"/onboarding":"/access");
  const {supabase,context}=current;
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)redirect("/login");
  const organization=await supabase.from("organizations").select("name,branding").eq("id",context.orgId).single();
  if(organization.error)redirect("/onboarding");
  const branding=resolveBranding(organization.data.name,organization.data.branding,context.orgId),preset=BRAND_PRESETS[branding.accent];
  const style={"--color-primary":preset.primary,"--color-primary-hover":preset.hover,"--color-primary-soft":preset.soft,"--color-ring":preset.primary,"--color-brand-gold":preset.gold} as CSSProperties;
  const preview=/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/)/.test(process.env.NEXT_PUBLIC_SUPABASE_URL??"");
  const publishingPaused=preview||process.env.POPAPOST_DISPATCH_PAUSED==="1";
  return (
    <div style={style} className="flex min-h-screen flex-col md:h-screen md:flex-row">
      <style>{`:root{--color-primary:${preset.primary};--color-primary-hover:${preset.hover};--color-primary-soft:${preset.soft};--color-ring:${preset.primary};--color-brand-gold:${preset.gold}}`}</style>
      <Sidebar user={user} branding={branding} />
      <main className="min-w-0 flex-1 md:overflow-y-auto">{context.role==="developer"&&<div className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary-soft px-4 py-3 text-xs text-primary"><span>Developer support · Acting as {user.email}</span><a className="underline" href="/developer">Developer console / End support</a></div>}{publishingPaused&&<div className="flex flex-wrap items-center justify-between gap-2 border-b bg-status-scheduled-bg px-4 py-2 text-xs text-status-scheduled-text md:px-8"><span>{preview?"Local preview":"Pilot"} · Automatic sending is paused</span><span>Times use your organization’s timezone</span></div>}<div className="p-4 md:p-8">{children}</div></main>
    </div>
  );
}
