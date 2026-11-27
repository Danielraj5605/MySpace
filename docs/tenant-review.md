# Tenant findings for MySpace

Reviewed the sibling `../tentant` source and migrations on 2026-11-27. Paths below are relative to that repository. Production migration history, grants and deployed app revision still need verification.

| Section 7.1 assumption | Verdict | Evidence and consequence |
|---|---|---|
| Permanent expense ID | Confirmed | `supabase/migrations/20261107000001_money.sql` defines the expense UUID. The edit branch in `20261123000001_social.sql` retains that UUID while replacing items and shares. |
| Saved final member share | Confirmed | The money migration declares `expense_shares.amount_paise bigint` and primary key `(expense_id, member_id)`. A zero amount is valid. Guest amounts live separately on the expense. Import the member's stored paise directly. |
| Member linked to the proposed sign-in identity | Different | `supabase/migrations/20261109000001_own_auth.sql` links members to Tenant's `app_users`. `lib/auth/server.ts` verifies the signed session cookie and `lib/flat.ts` resolves active membership. MySpace has an independent Supabase identity. |
| Removal distinguishable from a current share | Confirmed | `20261112000001_admin_overrides.sql` hard-deletes unsettled expenses. Shares cascade on deletion. The current save function replaces the share set on edit. Absence in a complete snapshot of the same membership covers either removal cause. |
| Date, rent and WiFi semantics | Confirmed | `app/(app)/money/new/page.tsx` defaults the editable calendar date to today in the flat's timezone. `lib/money.ts` groups by `expense_date`. `20261114000001_maid_pay.sql` seeds Rent and WiFi with the all-members rule. Monthly chores can remind someone to pay rent. Only expense shares carry spending. |
| Per-flat RLS governs Tenant reads | Different | The own-auth migration dropped the original per-flat policies and revoked table access from the API's anonymous and authenticated roles. `lib/supabase/server.ts` uses a privileged server client. The personal export needs explicit account, active flat and member checks. |

An expense creator or flat admin can edit or delete an unsettled expense. Settlement sets a flag and locks the split. Keep settled shares in spending totals. See `20261112000001_admin_overrides.sql` and `20261123000001_social.sql` in `supabase/migrations/`.

All-members splits include eligible away flatmates. Present-only defaults exclude full-day absences. Cook and maid pay can use scheduled days worked and optional weighting by days present. Manual selections and locks affect final shares. Later attendance changes do not recalculate a saved share. See `lib/engine/money.ts`, `lib/engine/presence.ts` and `app/(app)/money/split-form.tsx`.

Flat switches can retain a former membership for its history. Bind each import to a verified account, flat and member. The display ledger in `lib/money.ts` is scoped to a month and treats a failed share lookup as an empty result. Sync requires a complete, validated snapshot before marking anything removed. See `supabase/migrations/20261122000001_switch_flats.sql`.
