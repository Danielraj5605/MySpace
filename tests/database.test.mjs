import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const alice = randomUUID();
const bob = randomUUID();
const insertions = {
  tasks: "title, task_date) values ('Fixture', date '2026-11-27')",
  monthly_goals: "title, month) values ('Fixture', date '2026-11-01')",
  categories: "name) values ('Fixture')",
  expenses: "title, amount_paise, spent_on) values ('Fixture', 100, date '2026-11-27')",
  budgets: "month, limit_paise) values (date '2026-11-01', 100)",
  weekly_reviews: "week_start, next_change) values (date '2026-11-23', 'Fixture')",
};
const changes = {
  tasks: "title = 'Updated'", monthly_goals: "is_done = true", categories: "name = 'Updated'",
  expenses: "note = 'Updated'", budgets: "limit_paise = 200", weekly_reviews: "next_change = 'Updated'",
};
const ownerRows = {};
let imported;
async function asUser(id) {
  await db.exec("reset role; set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
}
function denied(action, code = "42501") {
  return assert.rejects(action, (error) => error.code === code);
}

before(async () => {
  // The harness supplies Supabase roles and Auth's verified subject at the SQL boundary.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `);
  await db.query("insert into auth.users values ($1), ($2)", [alice, bob]);
  await db.exec(await readFile(new URL("../supabase/migrations/20261127000001_phase_zero.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("../supabase/migrations/20261129000001_planner_indexes.sql", import.meta.url), "utf8"));
  await db.query("insert into public.sync_state(user_id) values ($1)", [alice]);
  await db.query("insert into private.tenant_credentials(user_id, encrypted_token) values ($1, 'fixture')", [alice]);
  const result = await db.query(`insert into public.expenses
    (user_id, title, amount_paise, spent_on, source, external_id, tenant_flat_id, tenant_member_id)
    values ($1, 'Imported', 0, date '2026-11-27', 'tenant', 'fixture', $2, $3) returning id`,
    [alice, randomUUID(), randomUUID()]);
  imported = result.rows[0].id;
  await asUser(alice);
  for (const [table, values] of Object.entries(insertions)) {
    const result = await db.query("insert into public." + table + " (" + values + " returning id");
    ownerRows[table] = result.rows[0].id;
  }
});
after(() => db.close());

test("two database accounts can access their own rows and cannot read, update, delete or insert as the other owner", async () => {
  for (const [table, values] of Object.entries(insertions)) {
    const id = ownerRows[table];
    await asUser(alice);
    assert.equal((await db.query("update public." + table + " set " + changes[table] + " where id = $1 returning id", [id])).rows.length, 1);
    await asUser(bob);
    assert.equal((await db.query("select id from public." + table + " where id = $1", [id])).rows.length, 0);
    assert.equal((await db.query("update public." + table + " set " + changes[table] + " where id = $1 returning id", [id])).rows.length, 0);
    assert.equal((await db.query("delete from public." + table + " where id = $1 returning id", [id])).rows.length, 0);
    const spoof = values.replace(") values (", ", user_id) values (").replace(/\)$/, ", $1)");
    await denied(db.query("insert into public." + table + " (" + spoof, [alice]));
    const own = await db.query("insert into public." + table + " (" + values + " returning user_id, id");
    assert.equal(own.rows[0].user_id, bob);
    assert.equal((await db.query("delete from public." + table + " where id = $1 returning id", [own.rows[0].id])).rows.length, 1);
  }
  assert.equal((await db.query("select id from sync_state")).rows.length, 0);
  await asUser(alice);
  assert.equal((await db.query("select id from sync_state")).rows.length, 1);
  await denied(db.query("update sync_state set last_error = 'forged'"));
});

test("a foreign category is rejected on insert and update, and removing an owned category retains its expense", async () => {
  await asUser(bob);
  const category = (await db.query("insert into categories(name) values ('Private') returning id")).rows[0].id;
  await asUser(alice);
  await denied(db.query("insert into expenses(title, amount_paise, spent_on, category_id) values ('Test', 1, current_date, $1)", [category]), "23503");
  await denied(db.query("update expenses set category_id = $1 where id = $2", [category, ownerRows.expenses]), "23503");
  await db.query("update expenses set category_id = $1 where id = $2", [ownerRows.categories, ownerRows.expenses]);
  await db.query("delete from categories where id = $1", [ownerRows.categories]);
  assert.equal((await db.query("select category_id from expenses where id = $1", [ownerRows.expenses])).rows[0].category_id, null);
});

test("both browser roles lack all credential access and anonymous reads are denied on every app table", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec("reset role; set role " + role);
    for (const statement of ["select * from private.tenant_credentials", "insert into private.tenant_credentials(encrypted_token) values ('x')",
      "update private.tenant_credentials set encrypted_token = 'x'", "delete from private.tenant_credentials", "truncate private.tenant_credentials"]) {
      await denied(db.query(statement));
    }
    if (role === "anon") {
      for (const table of [...Object.keys(insertions), "sync_state"]) await denied(db.query("select * from public." + table));
    }
  }
});

test("tenant facts and trusted identity resist browser edits while personal annotations can change", async () => {
  await asUser(alice);
  assert.equal((await db.query("update expenses set note = 'mine', worth_tag = 'needed' where id = $1 returning amount_paise", [imported])).rows.length, 1);
  await denied(db.query("update expenses set amount_paise = 9 where id = $1", [imported]));
  await denied(db.query("update expenses set source = 'manual' where id = $1", [imported]));
  await denied(db.query("update expenses set user_id = $1 where id = $2", [bob, ownerRows.expenses]));
  assert.equal((await db.query("delete from expenses where id = $1 returning id", [imported])).rows.length, 0);
});

test("the database enforces priority capacity, original task date, month boundaries and whole nonnegative paise", async () => {
  await asUser(alice);
  for (const slot of [1, 2, 3]) await db.query("insert into tasks(title, task_date, priority_slot) values ('Priority', current_date, $1)", [slot]);
  await denied(db.query("insert into tasks(title, task_date, priority_slot) values ('Excess', current_date, 4)"), "23514");
  await denied(db.query("insert into tasks(title, task_date, priority_slot) values ('Duplicate', current_date, 3)"), "23505");
  const result = await db.query("update tasks set task_date = date '2026-12-01' where id = $1 returning original_date::text", [ownerRows.tasks]);
  assert.equal(result.rows[0].original_date, "2026-11-27");
  await denied(db.query("update tasks set original_date = current_date where id = $1", [ownerRows.tasks]));
  await denied(db.query("insert into budgets(month, limit_paise) values (date '2026-11-30', 100)"), "23514");
  await denied(db.query("update expenses set amount_paise = -1 where id = $1", [ownerRows.expenses]), "23514");
  await denied(db.query("update expenses set amount_paise = '0.12' where id = $1", [ownerRows.expenses]), "22P02");
});

test("planner indexes exist and monthly sums ignore removed Tenant shares", async () => {
  const indexes = await db.query("select indexname from pg_indexes where schemaname = 'public'");
  const names = indexes.rows.map((row) => row.indexname);
  assert.ok(names.includes("expenses_owner_spent_on_active_idx"));
  assert.ok(names.includes("tasks_owner_task_date_idx"));
  assert.ok(names.includes("goals_owner_month_idx"));
  await db.exec("reset role");
  await db.query("update expenses set removed_at = now() where id = $1", [imported]);
  const totals = await db.query("select coalesce(sum(amount_paise),0) as total from expenses where user_id=$1 and removed_at is null and spent_on >= date '2026-11-01' and spent_on < date '2026-12-01'", [alice]);
  assert.equal(Number(totals.rows[0].total), 100);
});
