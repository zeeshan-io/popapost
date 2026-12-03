import {createClient} from "@/lib/supabase/server";
import {redirect} from "next/navigation";
import {ProductBrand} from "@/components/product-brand";
import {DeveloperPanel} from "./developer-panel";
export const dynamic='force-dynamic';
export default async function DeveloperPage(){
 const client=await createClient(),{data:{user}}=await client.auth.getUser();if(!user)redirect('/login');
 const developer=await client.rpc('is_platform_developer');if(developer.error||developer.data!==true)return <main className="mx-auto max-w-lg space-y-4 p-8"><h1 className="text-xl font-semibold">Developer access required</h1><p className="text-sm text-muted-foreground">Use the account authorized to manage Popapost workspaces.</p><a href="/dashboard" className="text-primary underline">Return to your workspace</a></main>;
 const workspaces=await client.rpc('developer_workspaces');
 return <main className="mx-auto max-w-5xl space-y-8 p-4 sm:p-8"><header className="space-y-4 border-b pb-6"><ProductBrand className="h-10"/><div><p className="text-xs font-medium uppercase tracking-wide text-primary">Platform access</p><h1 className="mt-2 text-2xl font-semibold">Developer console</h1><p className="mt-2 text-sm text-muted-foreground">Set up client workspaces, invite their team and enter a recorded support session.</p></div></header><DeveloperPanel email={user.email??''} workspaces={workspaces.data??[]}/></main>;
}
