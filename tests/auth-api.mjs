// Run only against a dedicated MySpace test project with two disposable Auth accounts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const url = process.env.MYSPACE_TEST_URL;
const key = process.env.MYSPACE_TEST_PUBLISHABLE_KEY;
if (!url || !key?.startsWith("sb_publishable_")) throw Error("Set the test project URL and publishable key.");
const endpoint = new URL(url);
if (!["127.0.0.1", "localhost"].includes(endpoint.hostname)) {
  const expected = process.env.MYSPACE_PROJECT_REF;
  const linked = await readFile(new URL("../supabase/.temp/project-ref", import.meta.url), "utf8");
  if (!expected || !/^[a-z0-9]{20}$/.test(expected) || linked.trim() !== expected ||
      endpoint.href !== "https://" + expected + ".supabase.co/") {
    throw Error("The test URL, linked project and confirmed MySpace project reference must agree.");
  }
}

async function checkCredentialAccess(client, role) {
  // A zero-row query checks access without retrieving credential contents.
  for (const schema of ["public", "private"]) {
    const result = await client.schema(schema).from("tenant_credentials").select("id").limit(0);
    if (![400, 401, 403, 404, 406].includes(result.status) ||
        !["PGRST106", "PGRST205", "42501", "42P01"].includes(result.error?.code)) {
      throw Error("Credential access check was inconclusive or allowed for " + role + " in " + schema);
    }
  }
}

async function signIn(label) {
  const email = process.env["MYSPACE_TEST_" + label + "_EMAIL"];
  const password = process.env["MYSPACE_TEST_" + label + "_PASSWORD"];
  if (!email || !password) throw Error("Provide both disposable test logins.");
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw Error("Test sign-in failed for account " + label);
  return { client, id: data.user.id };
}

function ok(result) {
  if (result.error) throw Error("Unexpected database response: " + result.error.code);
  return result.data;
}

const a = await signIn("A");
const b = await signIn("B");
assert.notEqual(a.id, b.id, "Use distinct accounts.");
const signedOut = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
await checkCredentialAccess(signedOut, "signed out");
await checkCredentialAccess(a.client, "signed in");
const title = "Isolation fixture " + randomUUID();
const row = { title, spent_on: "2026-11-27", amount_paise: 123 };
let category;
let expense;
try {
  category = ok(await a.client.from("categories").insert({ name: title }).select("id").single()).id;
  expense = ok(await b.client.from("expenses").insert(row).select("id").single()).id;
  assert.deepEqual(ok(await a.client.from("expenses").select("id").eq("id", expense)), []);
  assert.deepEqual(ok(await a.client.from("expenses").update({ note: "Foreign write" }).eq("id", expense).select("id")), []);
  assert.deepEqual(ok(await a.client.from("expenses").delete().eq("id", expense).select("id")), []);
  assert.equal((await b.client.from("expenses").insert({ ...row, user_id: a.id })).error?.code, "42501");
  assert.deepEqual(ok(await b.client.from("categories").select("id").eq("id", category)), []);
  assert.equal((await b.client.from("expenses").insert({ ...row, category_id: category })).error?.code, "23503");
  assert.equal((await b.client.from("expenses").update({ category_id: category }).eq("id", expense)).error?.code, "23503");
  const own = ok(await b.client.from("expenses").select("note, category_id").eq("id", expense).single());
  assert.deepEqual(own, { note: null, category_id: null });
} finally {
  if (expense) ok(await b.client.from("expenses").delete().eq("id", expense));
  if (category) ok(await a.client.from("categories").delete().eq("id", category));
}
console.log("Passed two Auth logins, direct REST isolation, cross-user category links and both credential-access checks.");
