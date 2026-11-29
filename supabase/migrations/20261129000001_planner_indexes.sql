begin;

create index if not exists expenses_owner_spent_on_active_idx
  on public.expenses (user_id, spent_on desc)
  where removed_at is null;

create index if not exists tasks_owner_task_date_idx
  on public.tasks (user_id, task_date, status);

create index if not exists goals_owner_month_idx
  on public.monthly_goals (user_id, month);

commit;
