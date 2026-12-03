import type {ResolvingMetadata} from 'next';
import {invitationMetadata} from '@/lib/access/invitation-metadata';
export async function generateMetadata(_:unknown,parent:ResolvingMetadata){return invitationMetadata('/activate',parent);}
import {ActivationForm} from "./activation-form";
import {ProductBrand} from "@/components/product-brand";
export default function ActivatePage(){return <main className="flex min-h-screen items-center justify-center p-4"><section className="w-full max-w-md space-y-6 rounded-lg border bg-card p-6"><ProductBrand className="h-10"/><ActivationForm/></section></main>;}
