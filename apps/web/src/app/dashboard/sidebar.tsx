"use client";

import { createClient } from "@/lib/supabase/client";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@popapost/ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";

const navItems = [
  { href: "/dashboard", label: "Posts" },
  { href: "/dashboard/channels", label: "Channels" },
  { href: "/dashboard/schedule", label: "Schedule" },
];

export function Sidebar({ user }: { user: User }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-muted/30 px-4 md:hidden">
        <span className="text-base font-semibold">PopaPost</span>
        <Dialog>
          <DialogTrigger asChild>
            <Button type="button" variant="secondary" size="mobile">
              Menu
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Navigation</DialogTitle>
              <DialogDescription>
                Move between your organization&apos;s PopaPost workspaces.
              </DialogDescription>
            </DialogHeader>
            <nav className="mt-5 space-y-1" aria-label="Mobile navigation">
              {navItems.map((item) => (
                <DialogClose asChild key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={pathname === item.href ? "page" : undefined}
                    className={`flex min-h-11 items-center rounded-md px-3 text-sm ${
                      pathname === item.href
                        ? "bg-accent font-medium text-accent-foreground"
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </Link>
                </DialogClose>
              ))}
            </nav>
            <div className="mt-5 border-t pt-4">
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              <Button
                type="button"
                variant="ghost"
                size="mobile"
                className="mt-2 px-0 hover:bg-transparent hover:text-foreground"
                onClick={handleSignOut}
              >
                Sign out
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </header>

      <aside className="hidden w-56 shrink-0 flex-col border-r bg-muted/30 md:flex">
        <div className="p-4">
          <h2 className="text-lg font-semibold">PopaPost</h2>
        </div>
        <nav className="flex-1 space-y-1 px-2" aria-label="Primary navigation">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
              className={`block rounded-md px-3 py-2 text-sm ${
                pathname === item.href
                  ? "bg-accent font-medium text-accent-foreground"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="border-t p-4">
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          <Button
            type="button"
            variant="ghost"
            size="small"
            className="mt-2 px-0 hover:bg-transparent hover:text-foreground"
            onClick={handleSignOut}
          >
            Sign out
          </Button>
        </div>
      </aside>
    </>
  );
}
