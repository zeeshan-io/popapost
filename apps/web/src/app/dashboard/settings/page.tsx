import {Alert} from "@popapost/ui";
import {getCurrentPostContext} from "@/lib/posts/context";
import {resolveBranding} from "@/lib/branding";
import {BrandingForm} from "./branding-form";
export const dynamic="force-dynamic";
export default async function SettingsPage(){const current=await getCurrentPostContext();if(!current.success)return <Alert tone="error">{current.error}</Alert>;const organization=await current.supabase.from("organizations").select("name,branding").eq("id",current.context.orgId).single();if(organization.error)return <Alert tone="error">Appearance settings could not be loaded.</Alert>;return <div className="mx-auto max-w-5xl space-y-6"><header className="space-y-2 border-b pb-6"><p className="text-xs font-semibold uppercase tracking-wider text-primary">Your organization</p><h1 className="text-2xl font-semibold tracking-tight">Appearance</h1><p className="text-sm text-muted-foreground">Personalize your organization’s workspace within Popapost.</p></header><BrandingForm branding={resolveBranding(organization.data.name,organization.data.branding,current.context.orgId)} canManage={current.context.role==="owner"}/></div>;}
