"use client";

import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Mode = "login" | "forgot";

export function LoginForm({ onSignedIn }: { onSignedIn?: () => void } = {}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<Mode>("login");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    const supabase = createClient();


    // Login
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      setMessage(error.message);
    } else {
      if (onSignedIn) onSignedIn();
      else {const developer=await supabase.rpc("is_platform_developer");router.push(developer.data?"/developer":"/dashboard");}
    }
    setLoading(false);
  }

  if(mode==="forgot")return <div className="space-y-4 text-center"><h2 className="text-lg font-semibold">Password help</h2><p className="text-sm leading-6 text-muted-foreground">Contact your workspace owner. They can arrange account recovery after confirming your identity.</p><button type="button" className="min-h-11 text-sm text-primary underline" onClick={()=>{setMode("login");setMessage("");}}>Back to sign in</button></div>;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          name="email"
          autoComplete="username"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      {(
        <div className="space-y-2">
          <label htmlFor="password" className="text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            name="password"
            autoComplete="current-password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}
      <button
        type="submit"
        disabled={loading}
        className="min-h-11 w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {loading?"Signing in…":"Sign in"}
      </button>
      {message && (
        <p className="text-center text-sm text-muted-foreground">{message}</p>
      )}
      <div className="text-center text-xs text-muted-foreground">
        <button type="button" onClick={() => { setMode("forgot"); setMessage(""); }} className="min-h-11 hover:text-foreground">
          Forgot password?
        </button>
      </div>
      <p className="text-center text-xs leading-5 text-muted-foreground">Access is by invitation only. Contact your workspace owner for access.</p>
    </form>
  );
}
