# Personal Planner and Money Tracker: Project Specification

> **Working name:** MySpace (placeholder, rename any time)
> **Users:** Multiple private users, optionally linked to Tenant flat memberships
> **Related app:** Tenant (finished shared-flat app)
> **Date:** 27 November 2026

**How to read this:** The goal and the link to Tenant describe what you want. The tech choices, data model and phases are proposals you can change. Anything about Tenant's database is an **assumption** until checked against its real code.

---

## 1. Goal

A private app that answers three questions:

1. What should I do today and this month?
2. Where is my money going?
3. Which spending was useful, and which was unwanted?

### Success after two weeks of daily use
- Adding an expense usually takes under 10 seconds.
- You open the app on most days.
- You can name your top regret spends for the week.

---

## 2. Product and account rules

- One email/password identity is intended to work in MySpace and Tenant through MySpace Supabase Auth. The application databases remain separate.
- Sign-up requires an invitation enforced by a trusted server path. Direct calls to Supabase Auth must not bypass the limit. Email confirmation and password reset are required.
- MySpace works without Tenant or a flat. Each user's MySpace data remains private from other users, flatmates and flat admins.
- Any verified account may create a Tenant flat or join through the existing invitation or approval process. Account creation alone grants no access to an existing flat.
- Existing Tenant accounts link only through an authenticated, explicit linking flow. Preserve Tenant account and membership IDs and data. Never link by name, username or email alone. Keep old Tenant sign-in during transition.
- Account deletion, identity linking, rate limits, email delivery, abuse controls and a privacy notice require explicit design and verification.

## 3. Relationship with Tenant

| | Tenant | MySpace |
|---|---|---|
| Users | Flat members | Only you |
| Question | What must the flat do and pay? | How do I use my time and money? |
| Data | Chores, availability, menu, shared expenses | Tasks, plans, personal spending |
| Backend | Existing Supabase project | Separate Supabase project |

### Rules
1. **Separate apps and databases.** MySpace works even if Tenant is unavailable. Only the sync stops.
2. **One-way flow.** Expense data moves from Tenant to MySpace. MySpace never writes expense data to Tenant.
3. **Only your share.** MySpace imports what you owe for each expense, not the whole bill.
4. **Tenant owns the facts.** Amount, date and title of imported expenses are edited only in Tenant.
5. **MySpace owns your opinion.** Your tag, category and note stay in MySpace and survive every sync.
6. **Enter once.** Don't add flat expenses manually in MySpace.

### Money examples

| Situation | Your spending in MySpace |
|---|---|
| Flatmate pays ₹1,200; your share is ₹200 | ₹200 |
| You pay ₹1,200; your share is ₹200 | ₹200 (the other ₹1,000 is owed to you) |
| A flatmate pays you back | No change, and not income |
| You pay back a flatmate | No change (your share is already counted) |
| Your share is edited from ₹200 to ₹250 | The same entry becomes ₹250 |
| The expense is deleted, or you're removed from the split | The entry is excluded from totals |

MySpace therefore shows **what you consumed or owe**, not your bank balance. Who owes whom stays in Tenant.

---

## 4. Features

### 3.1 Money
- **Quick add:** type `180 swiggy`. The first version reads the amount and description.
- **Category:** suggested from your earlier entries or simple keyword rules; always editable.
- **Worth tag:**
  - **Needed:** you had to spend it.
  - **Worth it:** optional, and you're glad you did.
  - **Regret:** you'd skip it next time.
- Untagged entries are allowed and appear in a "To review" list.
- Edit and delete manual entries.
- Monthly totals by category, tag and source (manual or Tenant).
- Optional monthly budget.

The app may suggest a tag later, but you make the final choice.

### 3.2 Today
- Add, edit, complete and reschedule tasks.
- Choose up to three priorities for the day.
- Unfinished tasks appear as overdue. You decide whether to move or drop them.
- Show today's spending.

### 3.3 Month
- Calendar with tasks and daily spending.
- Select a date to see its details.
- Monthly goals (a short list).

### 3.4 Weekly review
- Tasks planned and completed.
- Total spending, compared with the previous week.
- Top regret spends.
- Untagged entries to review.
- One change to try next week.

### 3.5 Time and money insights (later)
- Example: food-order spending on days with unfinished priorities compared with other days.
- Show only after at least 4 weeks of data, with the number of days compared.
- Present results as patterns, not proof of cause.

### Not in version 1
In-app payments, bank or SMS import, income and investment tracking, AI advice, offline editing, push reminders and multiple users.

---

## 5. Screens

| Screen | Contents |
|---|---|
| Sign in | Your account only |
| Today | Priorities, tasks, today's spending, quick add |
| Month | Calendar, monthly goals, day details |
| Money | Expense list, filters, review list, summary |
| Review | Weekly review |
| Settings | Categories, budget, Tenant connection, data export |

Bottom navigation: **Today, Month, Money, Review**. Settings sits in the header. Design for mobile first.

---

## 6. Tech stack (proposed)

| Layer | Choice |
|---|---|
| App | Next.js with TypeScript, built as a PWA |
| Styling | Tailwind CSS |
| Database and sign-in | Supabase (new project) |
| Hosting | A free tier such as Vercel |

Check current free-plan limits before starting, including how many Supabase projects you can run and whether inactive ones are paused. Reuse code from Tenant where it fits.

---

## 7. Data model

Store money as **whole paise** (`bigint`): ₹180.50 is `18050`. Store calendar dates as `date`, using Asia/Kolkata to decide what "today" means.

Every table has `id uuid` (primary key), `user_id uuid`, `created_at` and `updated_at`, unless noted.

### `tasks`
| Column | Type | Notes |
|---|---|---|
| title | text | Required |
| task_date | date | Planned day; changes when rescheduled |
| original_date | date | First planned day; never changes |
| is_priority | boolean | Maximum 3 per day |
| status | text | `open`, `done`, `dropped` |
| completed_at | timestamptz | Optional |

Keep a task's first planned date in `original_date`. This stops rescheduling from hiding delays. For weekly counts, "planned" means tasks whose `original_date` falls in that week and "completed" means those with status `done`.

### `monthly_goals`
| Column | Type | Notes |
|---|---|---|
| month | date | First day of the month |
| title | text | Required |
| is_done | boolean | Default false |

### `categories`
| Column | Type | Notes |
|---|---|---|
| name | text | Unique for each user |
| keywords | text[] | Used for suggestions |

### `expenses`
| Column | Type | Notes |
|---|---|---|
| title | text | Required |
| amount_paise | bigint | Zero or more |
| spent_on | date | Required |
| category_id | uuid | Optional |
| worth_tag | text | `needed`, `worth_it`, `regret` or empty |
| note | text | Optional |
| source | text | `manual` or `tenant` |
| external_id | text | Tenant expense ID; empty for manual entries |
| removed_at | timestamptz | Set when no longer in your Tenant shares |
| tenant_flat_id | uuid | Tenant entries only |
| tenant_member_id | uuid | Tenant entries only |

Constraints:
- Unique on `(user_id, source, external_id)`.
- Tenant entries must have `external_id`, `tenant_flat_id` and `tenant_member_id`.
- Totals ignore rows where `removed_at` is set.

### `budgets`
`month date`, `limit_paise bigint`; unique on `(user_id, month)`.

### `weekly_reviews`
`week_start date`, `next_change text`; unique on `(user_id, week_start)`. Calculate the figures from tasks and expenses.

### `sync_state`
`tenant_account_id uuid`, `tenant_flat_id uuid`, `tenant_member_id uuid`, `last_success_at timestamptz`, `last_error text`. The Tenant IDs are separate from your MySpace user ID.

### `tenant_credentials`
`encrypted_token text`. Server access only, with no browser read policy.

### Security
- Enable row-level security on every table.
- Users can read and write only rows where `user_id = auth.uid()`. Exception: `tenant_credentials` has no browser access; only server code uses it, after checking who is signed in.
- Check that a linked category belongs to the same user.
- Disable public sign-up after creating your account.
- Never put a service-role or secret key in browser code or Git.

---

## 8. Tenant sync design

### 7.1 Tenant findings (Codex source review, not checked against the live database)
- `expenses.id` is a permanent UUID. Edits keep the ID and replace the share rows.
- `expense_shares.amount_paise` holds one final share per included member, including zero. Guest amounts are separate.
- Tenant has its own username/password sign-in and signed session cookie. `members.user_id` points to `app_users.id`, not a Supabase Auth user. The active member has no `left_on`.
- Deleting an unsettled expense removes it and its shares. In both deletion and removal from a split, your share is absent.
- `expense_date` is the spending date. Only a saved share counts as spending; chore reminders (including rent) do not.
- RLS is enabled, but `anon` and `authenticated` have no table access. Tenant's privileged server bypasses RLS and scopes queries itself.
- Settling locks an expense and creates no new spending row. Settled shares still count.

Before Phase 4, check the live database read-only: migration history, constraints, function definitions and grants. Also confirm the deployed app version.

### 7.2 Approach
**Connection**
1. While signed in to Tenant, you create a connection token. It is limited to reading your own shares.
2. Tenant makes a long random token, shows it once and stores only its hash, with the account, member, flat, expiry and revoked time. You can revoke it in Tenant.
3. You paste it into MySpace Settings. MySpace keeps it server-side, encrypted, with the encryption key in a server environment variable. It must never be readable by the browser, logged or committed.

**Sync**
1. The MySpace server verifies your MySpace sign-in, then calls a small Tenant export endpoint over HTTPS, sending the token in the Authorization header.
2. Tenant checks the token, expiry and revocation. It derives the account, member and flat from the stored authorization and confirms that membership is still active. The caller sends no member ID.
3. Tenant's server calls a read-only SQL function. Revoke execution from `public`, `anon` and `authenticated`; allow only Tenant's server role. The function must filter by the derived member and flat.
4. The function returns identity and all shares as one JSON value from a single consistent read. Tenant's database credentials never leave Tenant.
5. MySpace validates the response and applies it in one database transaction.

This needs a Tenant app change (token screen, revocation, endpoint) as well as SQL. Don't use the monthly ledger helper as the source, because it can treat a failed share lookup as an empty list.

```json
{
  "account_id": "uuid",
  "flat_id": "uuid",
  "member_id": "uuid",
  "share_count": 1,
  "shares": [
    {
      "expense_id": "uuid",
      "title": "Groceries",
      "share_paise": 20000,
      "spent_on": "2026-11-27"
    }
  ]
}
```

| Field | Tenant source |
|---|---|
| `expense_id` | `expenses.id` |
| `title` | `expenses.title` |
| `share_paise` | `expense_shares.amount_paise` (already paise) |
| `spent_on` | `expenses.expense_date` |

Include manual and scanned splits, **settled and unsettled**, wherever you have a share row. A zero share is valid; a missing row is a removal. Exclude guest shares, payer totals and chore reminders. Import the saved share without recalculating it from attendance or category defaults.

### 7.3 Applying a snapshot

| Case | Action |
|---|---|
| New ID | Insert it with `source = tenant` and no tag |
| Existing ID | Update title, amount and date only |
| ID returns after removal | Clear `removed_at` |
| Saved ID missing from snapshot | Set `removed_at` |

**Safety:** MySpace saves the account, flat and member IDs when you connect. Apply a snapshot only if all three match and `share_count` matches the validated list. An expired or revoked token, missing membership, changed flat, query error or incomplete response must change nothing. An empty list is valid only in a successful, identity-matched response.

Removals apply only to entries with the same Tenant flat and member IDs as the snapshot. If you change flats, sync stops. Old entries stay, and connecting to the new flat must not remove them.

### 7.4 When to sync
- When the app opens, if connected.
- When you tap **Sync now**.
- Show the last successful sync time and any error.
- Allow only one sync at a time, and ignore out-of-date results.

Background and real-time sync are not needed in version 1.

---

## 9. Implementation phases

Finish each phase's checks before moving on.

### Phase 0: Setup and Tenant check
- Create the repository and new Supabase project, in a folder beside Tenant (neither folder inside the other).
- Set up sign-in, tables, constraints and row-level security.
- Review Tenant's schema against section 7.1.
- Deploy a basic app.

**Done when:** you can sign in on your phone, another test user can't read your data, and Tenant gaps are written down.

### Phase 1: Money
- Quick add, categories and worth tags.
- Expense list, edit, delete and review list.
- Basic monthly totals.

**Done when:** `180 swiggy` saves as ₹180, persists after reload, and totals update after changes.

### Phase 2: Today
- Tasks, priorities, completion and rescheduling.
- Today's spending.
- PWA install support.

**Done when:** you can plan and finish a day on your phone. **Start daily use now.**

### Phase 3: Month
- Calendar, day details and monthly goals.
- Category and tag breakdown, plus optional budget.

**Done when:** calendar and summary totals match the expense list, including month boundaries.

### Shared account system (after Phase 3)
- Use MySpace Supabase Auth as the common identity authority with confirmed email, reset flow and server-enforced invite-only registration.
- Preserve independent application databases. Verify a trusted shared-identity token strategy before connecting Tenant.
- Implement explicit authenticated linking for existing Tenant accounts, preserving all legacy identifiers and keeping legacy login during migration.
- Audit every Tenant privileged-server data path for account, flat and membership authorization.
- Preserve existing flat invitation and approval semantics. New account creation grants no flat access.

### Phase 4: Tenant sync
- Add Tenant's token screen, revocation, export endpoint and read-only SQL function. Keep the proposal local until separately approved for hosted application.
- Add connect, disconnect, sync and status.
- Apply snapshots safely.

**Done when:** all checks below pass using test data.
- [ ] Running sync twice creates no duplicates.
- [ ] Editing a share updates the same entry and keeps its tag, category and note.
- [ ] Deleting an expense removes it from totals.
- [ ] Being removed from a split removes it from totals.
- [ ] Paying or receiving a settlement doesn't change spending.
- [ ] A failed or partial sync changes nothing.
- [ ] A token can't fetch another member's shares, and browser roles can't run the SQL function.
- [ ] Expired and revoked tokens are rejected.
- [ ] Settled shares are still included.
- [ ] Changing flats stops sync and preserves earlier entries.

### Phase 5: Weekly review
- Review screen with figures, top regrets and next change.
- Data export.

**Done when:** you can complete a review in a few minutes and its figures match your records.

### Phase 6: Improvements (excluded from this build)
Choose based on what annoys or helps you:
- Tag and category suggestions
- Time and money insights
- Reminders
- Bill scanning, reusing Tenant's work where possible
- Statement import

---

## 10. Instructions for the coding agent (Codex)

1. Read this whole document first.
2. Inspect Tenant's schema and code before designing shared identity or sync. Report where code differs from this spec.
3. Build in order and continue without a review stop between phases.
4. Don't add features outside the current phase.
5. Use database migrations for schema changes.
6. Test money parsing, totals, date boundaries, access rules and sync.
7. Use test data. Ask before changing either hosted database or Supabase settings. Never edit a dirty Tenant checkout.

---

## 11. Open decisions
- [ ] Final app name
- [ ] Starting categories
- [ ] Whether to import older Tenant expenses or start from a chosen date (if using a start date, apply it consistently to every sync)
