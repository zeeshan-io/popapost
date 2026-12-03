export const BRAND_PRESETS={
  emerald:{label:"Emerald",primary:"#047857",hover:"#065f46",soft:"#d1fae5",gold:"#b8892e"},
  verdant:{label:"Verdant",primary:"#15803d",hover:"#166534",soft:"#dcfce7",gold:"#b8892e"},
  navy:{label:"Navy",primary:"#102c46",hover:"#183d5f",soft:"#edf3f8",gold:"#b8892e"},
  jade:{label:"Jade",primary:"#0f766e",hover:"#115e59",soft:"#ccfbf1",gold:"#b8892e"},
} as const;
export interface OrganizationBranding {displayName:string;logoUrl:string|null;accent:keyof typeof BRAND_PRESETS;}
export function resolveBranding(name:string,branding:unknown,orgId:string):OrganizationBranding {
  const value=branding&&typeof branding==="object"?branding as Record<string,unknown>:{};
  const displayName=typeof value.displayName==="string"&&value.displayName.trim()?value.displayName.trim().slice(0,80):name;
  const accent=typeof value.accent==="string"&&value.accent in BRAND_PRESETS?value.accent as keyof typeof BRAND_PRESETS:"verdant";
  let logoUrl:string|null=null;
  if(value.logoUrl==="/branding/masjid-khadijah.png")logoUrl=value.logoUrl;
  else if(typeof value.logoUrl==="string")try{
    const url=new URL(value.logoUrl),base=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
    if(url.origin===base.origin&&url.pathname.startsWith(`/storage/v1/object/public/organization-logos/${orgId}/`))logoUrl=url.toString();
  }catch{/* Invalid/untrusted logo URLs use initials. */}
  return {displayName,accent,logoUrl};
}
