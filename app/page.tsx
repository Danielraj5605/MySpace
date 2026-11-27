"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";

export default function Home() {
  const [client, setClient] = useState<SupabaseClient>();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key?.startsWith("sb_publishable_")) {
      setMessage("Sign-in needs the MySpace project URL and publishable key.");
      setLoading(false);
      return;
    }

    const authClient = createClient(url, key, { auth: { detectSessionInUrl: false } });
    setClient(authClient);
    const { data } = authClient.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? "");
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      if (email) {
        const { error } = await client.auth.signOut({ scope: "local" });
        if (error) setMessage("Sign-out failed. Please try again.");
      } else {
        const { error } = await client.auth.signInWithPassword({
          email: String(fields.get("email")).trim(),
          password: String(fields.get("password")),
        });
        if (error) setMessage("Couldn’t sign in. Check your details and connection.");
        else form.reset();
      }
    } catch {
      setMessage("Couldn’t reach MySpace. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-svh grid place-items-center px-5 py-10">
      <section className="card" aria-labelledby="heading">
        <header className="wordmark"><span aria-hidden="true">M</span>MySpace</header>
        <h1 id="heading">{email ? "Your account" : "Sign in"}</h1>
        {loading ? <p role="status">Checking your session…</p> : (
          <form onSubmit={submit} className="grid gap-5">
            {email ? <p>Signed in as <strong>{email}</strong></p> : <>
              <label>Email<input name="email" type="email" autoComplete="username" required /></label>
              <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            </>}
            <button disabled={!client || busy}>{busy ? "Please wait…" : email ? "Sign out" : "Sign in"}</button>
          </form>
        )}
        <p role="status" aria-live="polite" className="feedback">{message}</p>
      </section>
    </main>
  );
}
