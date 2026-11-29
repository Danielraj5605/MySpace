"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { LazyMotion, domAnimation, m, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useState, type FormEvent, type PointerEvent } from "react";
import { AlmanacMark, Horizon } from "./almanac";

function lightPanel(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const card = event.currentTarget;
  const bounds = card.getBoundingClientRect();
  card.style.setProperty("--light-x", `${event.clientX - bounds.left}px`);
  card.style.setProperty("--light-y", `${event.clientY - bounds.top}px`);
}

export default function Home() {
  const [client, setClient] = useState<SupabaseClient>();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const reducedMotion = useReducedMotion();
  const buttonX = useSpring(0, { stiffness: 420, damping: 30 });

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
    void authClient.auth.getSession().then(({ data }) => {
      if (data.session) window.location.replace("/today");
    });
    const { data } = authClient.auth.onAuthStateChange((_event, session) => {
      if (session?.user.email) window.location.replace("/today");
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
    <LazyMotion features={domAnimation}>
      <main className="almanac">
        <header className="masthead">
          <div className="wordmark"><AlmanacMark />MySpace</div>
          <span className="masthead-note">Personal planner</span>
        </header>
        <div className="spread">
          <section className="frontispiece" aria-labelledby="book-title">
            <h1 id="book-title">Plan your day.<br /><em>Know where your money goes.</em></h1>
            <p>Your private space for tasks, monthly goals and spending. Mark what was needed, worth it or a regret.</p>
            <ul className="sign-in-points"><li>Plan today and this month</li><li>Track your spending</li><li>Review your week</li></ul>
            <Horizon />
          </section>
          <section className="panel" aria-labelledby="heading" onPointerMove={lightPanel}>
            <div className="plate-rule" aria-hidden="true"><AlmanacMark small /><i /></div>
            <h2 id="heading">{email ? "Your account" : "Sign in"}</h2>
            {loading ? <p role="status" className="session-check"><span aria-hidden="true" />Checking your session…</p> : (
              <form onSubmit={submit} className="entry-form">
                {email ? <p className="account-line">Signed in as <strong>{email}</strong></p> : <>
                  <label>Email<input name="email" type="email" autoComplete="username" placeholder="you@example.com" required /></label>
                  <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
                </>}
                <m.button type="submit" disabled={!client || busy}
                  style={{ x: reducedMotion ? 0 : buttonX }}
                  onPointerMove={event => {
                    if (event.pointerType !== "mouse" || reducedMotion || busy) return;
                    const box = event.currentTarget.getBoundingClientRect();
                    buttonX.set(((event.clientX - box.left) / box.width - .5) * 5);
                  }}
                  onPointerLeave={() => buttonX.set(0)}
                  whileHover={reducedMotion ? undefined : { y: -2 }}
                  whileTap={reducedMotion ? undefined : { scale: .985, y: 1 }}
                  transition={{ type: "spring", stiffness: 440, damping: 29 }}>
                  {busy ? "Please wait…" : email ? "Sign out" : "Sign in"}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 12h16m-6-6 6 6-6 6" /></svg>
                </m.button>
              </form>
            )}
            <p role="status" aria-live="polite" className="feedback">{message}</p>
          </section>
        </div>
      </main>
    </LazyMotion>
  );
}
