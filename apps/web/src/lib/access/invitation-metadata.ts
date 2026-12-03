import type {Metadata,ResolvingMetadata} from 'next';
import {INVITATION_PREVIEW_VERSION} from './invitation-link.mjs';

/** Public branding only: never include activation tokens or invited identities. */
export async function invitationMetadata(path:'/activate'|'/invite',parent:ResolvingMetadata):Promise<Metadata>{
  const site=await parent;
  const url=new URL(path,site.metadataBase??'https://popapost.com');
  url.searchParams.set('preview',INVITATION_PREVIEW_VERSION);
  const title=site.title?.absolute??'Popapost';
  return {
    robots:{index:false,follow:false},referrer:'no-referrer',
    openGraph:{type:'website',siteName:'Popapost',title,description:site.description??undefined,url,
      images:site.openGraph?.images?.map(image=>({url:typeof image==='object'&&'url' in image?image.url:image,width:1200,height:630,type:'image/png',alt:title}))??[]},
  };
}
