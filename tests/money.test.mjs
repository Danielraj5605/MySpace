import assert from "node:assert/strict";
import { test } from "node:test";
import { monthBounds, parseQuickExpense, sumPaise } from "../lib/money.mjs";

test("quick expense parsing stores exact paise and keeps the full description", () => {
  assert.deepEqual(parseQuickExpense("180 swiggy"), { amountPaise: 18000, title: "swiggy" });
  assert.deepEqual(parseQuickExpense("₹ 180.5 lunch with friends"), { amountPaise: 18050, title: "lunch with friends" });
  assert.deepEqual(parseQuickExpense("0.01 tea"), { amountPaise: 1, title: "tea" });
});

test("quick expense parsing rejects malformed, over-precision and unsafe amounts", () => {
  for (const value of ["swiggy 180", "180", "1.001 tea", "-2 tea", "90071992547410.00 tea", "NaN tea"]) {
    assert.equal(parseQuickExpense(value), null, value);
  }
});

test("monthly bounds handle leap years and year boundaries", () => {
  assert.deepEqual(monthBounds("2028-02"), { from: "2028-02-01", through: "2028-02-29" });
  assert.deepEqual(monthBounds("2027-02"), { from: "2027-02-01", through: "2027-02-28" });
  assert.deepEqual(monthBounds("2026-12"), { from: "2026-12-01", through: "2026-12-31" });
});

test("expense totals preserve paise and accept database bigint strings", () => {
  assert.equal(sumPaise([{ amount_paise: "101" }, { amount_paise: 99 }]), 200);
});
