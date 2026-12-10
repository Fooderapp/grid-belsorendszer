-- Grid Project · 0005: automatikus havi időszakok és szigorúbb hozzászólási jog

-- ───────────────────────── Havi időszakok ─────────────────────────
-- Minden naptári hónap egy időszak ("2026. december"). Nem kell kézzel indítani:
-- óránként és minden jóváhagyáskor biztosítjuk, hogy a folyó hónapé létezzen és az legyen az aktív.
alter table public.periods add column if not exists month date unique;

create or replace function public.ensure_month_period(p_day date default (now() at time zone 'Europe/Budapest')::date)
returns uuid language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_day)::date; pid uuid;
  names text[] := array['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'];
begin
  select id into pid from public.periods where month = m;
  if pid is null then
    insert into public.periods (name, month) values (extract(year from m)::int || '. ' || names[extract(month from m)::int], m)
    on conflict (month) do nothing returning id into pid;
    if pid is null then select id into pid from public.periods where month = m; end if;
  end if;
  return pid;
end $$;

create or replace function public.sync_current_period()
returns uuid language plpgsql security definer set search_path = public as $$
declare pid uuid := public.ensure_month_period();
begin
  update public.app_settings set current_period_id = pid where id = 1 and current_period_id is distinct from pid;
  return pid;
end $$;

-- A jóváhagyott task pontja a jóváhagyás hónapjához számít
create or replace function public.approve_task(p_task uuid)
returns public.tasks language plpgsql security definer set search_path = public as $$
declare t public.tasks; cur uuid;
begin
  if not public.is_lead() then raise exception 'not_allowed'; end if;
  cur := public.sync_current_period();
  update public.tasks set status = 'done', done_at = now(), period_id = cur, updated_at = now()
   where id = p_task and status = 'review' returning * into t;
  if not found then raise exception 'not_allowed'; end if;
  return t;
end $$;

revoke execute on function public.ensure_month_period(date), public.sync_current_period() from anon, authenticated, public;

do $$ begin perform cron.unschedule('grid-month-period'); exception when others then null; end $$;
select cron.schedule('grid-month-period', '2 * * * *', $$ select public.sync_current_period(); $$);
select public.sync_current_period();

-- ───────────────────────── Hozzászólási jog ─────────────────────────
-- Szabad (poolban lévő) taskhoz csak lead írhat; elvállalás után a gazdája és a leadek.
-- Olvasni továbbra is mindenki tudja a szabad taskot.
create or replace function public.can_comment_task(p_task uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_lead() or exists (
    select 1 from public.tasks t where t.id = p_task and t.assignee = auth.uid() and t.status in ('assigned', 'review')
  );
$$;
grant execute on function public.can_comment_task(uuid) to authenticated;

drop policy if exists activity_comment on public.task_activity;
create policy activity_comment on public.task_activity for insert to authenticated
  with check (kind = 'comment' and source = 'portal' and author_id = auth.uid() and discord_message_id is null
              and public.is_member() and public.can_comment_task(task_id));
