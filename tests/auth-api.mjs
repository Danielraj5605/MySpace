// Run only against a dedicated MySpace test project with two disposable Auth accounts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.MYSPACE_TEST_URL;
const key = process.env.MYSPACE_TEST_PUBLISHABLE_KEY;
if (!url || !key?.startsWith("sb_publishable_")) throw Error("Set the test project URL and publishable key.");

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
console.log("Passed two Auth logins, direct REST isolation and cross-user category checks.");
