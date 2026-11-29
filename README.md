# MySpace · Phases 0–5

MySpace is an independent Next.js app with email/password sign-in through its own Supabase project. Use the project directory containing this README for Git and deployment. Tenant is a read-only sibling.

## Build plan and current blockers

The requested order is Money, Today/PWA, Month, shared identity and Tenant account linking, safe Tenant expense sync, then weekly review/export. Local implementation will continue without hosted changes.

Risks include cross-project identity verification, invitation enforcement that cannot be bypassed by direct Auth calls, preserving legacy Tenant identities and data, auditing every privileged Tenant server path, and making expense removals depend only on a complete verified snapshot. Never treat a working UI as proof that identity isolation or sync is secure.

The Tenant sibling at `../tentant` currently has extensive staged, unstaged and untracked changes. Per the user's instruction, do not edit it until its working tree is clean and the user explicitly provides an appropriate safe state. Shared account, Tenant changes, sync and Tenant tests therefore remain blocked. Hosted sign-up stays disabled.

The owner reports that Phase 0 was applied manually to `myspace` (`govfmopcoriqaspkgbcy`) and verified in the dashboard. Do not replay or edit `20261127000001_phase_zero.sql`. All further schema work belongs in a new migration. Hosted SQL, Auth settings and deployment require approval.

## Current local implementation

Phase 1 (Money) is implemented locally: quick entry parses rupee amounts into whole paise, categories and Needed/Worth it/Regret tags, monthly list and totals, category/tag breakdowns, review filters, and manual edit/delete. Tenant-imported expense facts remain read-only while the owner can edit personal annotations. A new additive index migration is in `supabase/migrations/20261129000001_planner_indexes.sql`; it is for a future approved database change and has not been applied anywhere hosted.

Phase 2 (Today/PWA) is implemented locally: task entry, completion, up to three priority slots enforced by database constraints, overdue tasks, rescheduling/drop, same-day spending and quick expense entry. The PWA manifest, icon and network-only service worker are included; private pages and data are not cached. Phase 3 (Month) is implemented locally: month calendar and day details, monthly goals and optional monthly budget/progress. Settings supports personal categories and keyword configuration. Phase 5 (Review/export) is implemented locally: weekly task completion, current and previous week spending, regret and untagged lists, a saved next-week intention, and JSON export of MySpace tables. Phase 4 (Tenant sync), shared MySpace/Tenant accounts, sign-up/password reset, and Tenant work are outside the current MySpace-only scope. Tenant has uncommitted work and remains untouched. Do not treat MySpace sign-in as Tenant authorization. Hosted sign-up remains disabled.

Validation for Phases 1, 2, 3 and 5: local synthetic PostgreSQL policy/constraint tests and money/date tests, TypeScript typecheck, production build and `git diff --check`. These do not verify browser interaction against hosted Supabase. No hosted migration or Auth setting was changed and no deployment occurred. Hosted-only behavior remains not verified.

### Resume next

A local browser session against synthetic Supabase credentials remains unverified. Hosted database changes, Auth setting changes or deployment require separate approval. Before applying the new planner index migration or changing Auth settings, show the target, exact SQL, backup and rollback plan and obtain approval. Do not replay or edit `20261127000001_phase_zero.sql`.
## Local checks

Use Node 24 and npm. Install with `npm ci`. Run `npm test`, `npm run build` and `npm run typecheck`. The database suite runs the migration in embedded PostgreSQL with a synthetic Auth schema, two users, API roles and the verified subject normally supplied by Supabase. It exercises actual SQL policies, grants and constraints. It does not start Supabase Auth or PostgREST.

For a full-stack check, apply the migration in `supabase/migrations` to a dedicated MySpace test instance and create two disposable, confirmed email/password accounts using its administrator interface. A local Supabase stack requires the Supabase CLI and a running Docker-compatible runtime. The checked-in Auth configuration disables public and anonymous registration. Administrators can provision test accounts when registration is disabled.

Run `node tests/auth-api.mjs` with these values set privately in the process environment:

- `MYSPACE_TEST_URL` and `MYSPACE_TEST_PUBLISHABLE_KEY` for that MySpace test instance.
- For hosted checks, set `MYSPACE_PROJECT_REF` to the reference independently verified for MySpace in the Supabase dashboard. Link the CLI from this repository to that same project. The test checks its reference against both the local link and the test URL before making a request.
- `MYSPACE_TEST_A_EMAIL`, `MYSPACE_TEST_A_PASSWORD`, `MYSPACE_TEST_B_EMAIL` and `MYSPACE_TEST_B_PASSWORD` for the two test accounts.

The script signs in both accounts and uses their sessions to check direct REST reads, updates, deletes, forged ownership and cross-user category links. It probes the default and private schemas for credential access, both signed out and signed in, without retrieving token contents. Use disposable data. Do not supply a privileged key.

## Hosted setup and phone check

### Hosted migration record

The owner manually applied `20261127000001_phase_zero.sql` in the SQL Editor of the separate `myspace` project (`govfmopcoriqaspkgbcy`). The owner confirmed success, RLS on all eight tables, the expected policies, and the expected browser and service-role privileges on `private.tenant_credentials`.

SQL Editor execution bypassed Supabase migration history. Treat version `20261127000001` as already applied on this project. Before any future automated migration push, reconcile the history for this version without replaying its SQL.

### Setup checklist

1. For a new MySpace project, verify its reference and check the hosted migration record above before applying any pending migration. Keep the `private` schema outside the Data API's exposed schemas.
2. Provision the owner using Supabase's administrator interface. Complete the two-account test on the test instance. In the hosted project's Auth settings disable **Allow new users to sign up** and anonymous sign-ins. Local config does not change hosted settings. Keep only the owner provisioned on production. Disabling registration leaves existing test logins active.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the MySpace hosting project before the build. Use the MySpace publishable key. For local development use the same two names in an ignored `.env.local` and run `npm run dev`. Phase 0 needs no privileged key or Tenant credential.
4. After deployment approval, deploy the Next.js project and set the hosted Supabase Auth Site URL to the HTTPS app URL. On the phone, sign in, reload to confirm the session persists, sign out, then reload again to confirm the sign-in screen returns.

## Database decisions

The composite category foreign key checks both expense owner and category ID. Three numbered priority slots per owner/day enforce the maximum under concurrent writes. A null slot means ordinary task. The database derives `is_priority` and preserves `original_date` when rescheduling.

Browser roles cannot access `private.tenant_credentials`. Only the server can write connection identity and imported expense facts. The owner can read their sync status and annotate their imported expenses. Phase 0 implements storage and permissions only.

## Token design notes for Phase 4

The browser necessarily sees a token when it is shown in Tenant and pasted into MySpace. Interpret the spec's browser restriction as applying after submission. Use HTTPS and a write-only form, keep the value out of URLs, analytics, logs, error details and browser storage, and never echo it back. Specify authenticated encryption, a fresh nonce per encryption and a key version for rotation. Keep the encryption key separate from the database.

Derive the MySpace owner from the verified session before privileged credential access. Bind ciphertext to that owner. Keep the Tenant export URL server-configured and reject redirects that could disclose the bearer token. A matching count can accompany a truncated query if both were computed after truncation. Generate the full data and count in a single consistent, uncapped database read, validate unique expense IDs and use a lossless representation for bigint paise across JSON. Verify membership and token validity in that same read or transaction. Pin the verified account, flat and member before applying removals.

See [the source review](docs/tenant-review.md) for the Tenant evidence and remaining live checks.
