import {resolveTenant} from "@popapost/core";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  const tenant=resolveTenant(request.headers.get("host"),process.env.POPAPOST_TENANT_DOMAINS);
  if(tenant.kind==="denied")return new NextResponse("Workspace address unavailable.",{status:403});
  let supabaseResponse = NextResponse.next({ request });
  // Next sees loopback behind a tunnel. The public origin is trusted configuration;
  // never use an unverified forwarded host. Keep any refreshed session cookies.
  function redirectTo(path: string) {
    const response = NextResponse.redirect(new URL(path, process.env.POPAPOST_PUBLIC_ORIGIN || request.nextUrl.origin));
    for (const cookie of supabaseResponse.cookies.getAll()) response.cookies.set(cookie);
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refresh the session — do not remove this
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Redirect unauthenticated users to login (except public routes)
  const isPublicRoute =
    request.nextUrl.pathname === "/" ||
    request.nextUrl.pathname === "/invite" ||
    request.nextUrl.pathname === "/access" ||
    request.nextUrl.pathname === "/activate" ||
    request.nextUrl.pathname.startsWith("/developer") ||
    request.nextUrl.pathname.startsWith("/login") ||
    request.nextUrl.pathname.startsWith("/auth") ||
    request.nextUrl.pathname.startsWith("/reset-password");

  if (!user && !isPublicRoute) {
    return redirectTo("/login");
  }

  if(user&&tenant.kind==="bound"&&!isPublicRoute){
    const member=await supabase.rpc("workspace_role",{target_org:tenant.orgId});
    if(member.error||!member.data){
      if(request.method!=="GET"||request.nextUrl.pathname.startsWith("/api/"))return NextResponse.json({error:"Workspace access required."},{status:403});
      return redirectTo("/access");
    }
  }

  // A returning signed-in visitor should enter the app directly, including
  // visits to the public landing URL. getUser above still verifies the session.
  if (user && (request.nextUrl.pathname === "/" || request.nextUrl.pathname === "/login")) {
    const developer=await supabase.rpc("is_platform_developer");
    return redirectTo(developer.data?"/developer":"/dashboard/content");
  }

  return supabaseResponse;
}
