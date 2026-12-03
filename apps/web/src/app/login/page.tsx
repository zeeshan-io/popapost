import {ProductBrand} from "@/components/product-brand";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const developer=await supabase.rpc("is_platform_developer");
    redirect(developer.data?"/developer":"/dashboard");
  }

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-sm space-y-6 px-4">
        <div className="space-y-2 text-center">
          <h1><ProductBrand className="mx-auto h-12"/></h1>
          <p className="text-sm text-muted-foreground">
            Sign in to manage your content and schedule
          </p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
