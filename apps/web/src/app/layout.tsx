import type { Metadata } from "next";
import {headers} from "next/headers";
import {resolveTenant} from "@popapost/core";
import "./globals.css";

export async function generateMetadata():Promise<Metadata> {
  const host=(await headers()).get("host");
  const tenant=resolveTenant(host,process.env.POPAPOST_TENANT_DOMAINS);
  // Use only an explicitly configured tenant host, never a forwarded header.
  // Public previews do not query authenticated organization/content records.
  const origin=new URL(tenant.kind==="bound"?`https://${host!.toLowerCase().replace(/:[0-9]+$/,"")}`:"https://popapost.com");
  const masjid=origin.hostname==="masjidkhadijah.popapost.com";
  const title=masjid?"Popapost · Masjid Khadijah":"Popapost";
  const description=masjid?"Plan and schedule WhatsApp programs, events and announcements for Masjid Khadijah. Secure access for the authorized team.":"Create your content once, then plan a week or month of WhatsApp updates for your community.";
  const image=masjid?"/branding/share/masjid-khadijah-v1.png":"/branding/share/popapost-v1.png";
  const alt=masjid?"Popapost · Masjid Khadijah — WhatsApp updates, planned ahead.":"Popapost — WhatsApp updates, planned ahead.";
  return {
    metadataBase:origin,title,description,
    icons:{icon:[{url:"/branding/popapost/popapost-mark.svg",type:"image/svg+xml"},{url:"/branding/share/icon-32.png",type:"image/png",sizes:"32x32"}],apple:{url:"/branding/share/apple-icon-180.png",sizes:"180x180",type:"image/png"}},
    openGraph:{type:"website",siteName:"Popapost",title,description,url:origin,images:[{url:image,width:1200,height:630,type:"image/png",alt}]},
    twitter:{card:"summary_large_image",title,description,images:[{url:image,alt}]},
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
