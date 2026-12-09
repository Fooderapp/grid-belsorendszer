-- Grid Project · 0002: task aktivitás (ClickUp-szerű Activity fül) és Discord fórum-szálak
-- Minden task egy Discord fórumposzt: szabad állapotban a #task-pool fórumban,
-- elvállalás után a gazdája saját kategóriájának "tasks" fórumában.

-- ───────────────────────── Új mezők ─────────────────────────
alter table public.tasks
  add column if not exists discord_thread_id text,      -- a task jelenlegi fórumposztja (szál)
  add column if not exists discord_thread_parent text,  -- melyik fórum csatornában van
  add column if not exists discord_last_msg text;       -- az utolsó beolvasott Discord üzenet (szinkronhoz)

alter table public.profiles
  add column if not exists discord_tasks_channel_id text; -- a tag saját "tasks" fóruma

-- Csatornánkénti webhook a portálon írt hozzászólásokhoz (a szerző nevével és avatárjával jelennek meg)
create table if not exists public.discord_webhooks (
  channel_id text primary key,
  webhook_id text not null,
  token text not null,
  created_at timestamptz not null default now()
);
alter table public.discord_webhooks enable row level security; -- nincs policy: csak service role

-- ───────────────────────── Aktivitás ─────────────────────────
create table if not exists public.task_activity (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks on delete cascade,
  kind text not null check (kind in ('comment', 'event')),
  source text not null check (source in ('portal', 'discord', 'system')),
  event text,                                   -- created, claimed, submitted, rework, approved, released, attachment
  author_id uuid references public.profiles on delete set null,
  author_name text,
  author_avatar text,
  body text not null default '' check (char_length(body) <= 4000),
  meta jsonb not null default '{}',
  discord_message_id text unique,
  created_at timestamptz not null default now()
);
create index if not exists task_activity_task_idx on public.task_activity (task_id, id);

-- Ki látja egy task aktivitását: leadek mindig, a szabad taskot mindenki, a foglaltat csak a gazdája.
create or replace function public.can_see_task(p_task uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_lead() or exists (
    select 1 from public.tasks t where t.id = p_task and (t.status = 'open' or t.assignee = auth.uid())
  );
$$;

alter table public.task_activity enable row level security;
drop policy if exists activity_read on public.task_activity;
create policy activity_read on public.task_activity for select to authenticated
  using (public.is_member() and public.can_see_task(task_id));
drop policy if exists activity_comment on public.task_activity;
create policy activity_comment on public.task_activity for insert to authenticated
  with check (kind = 'comment' and source = 'portal' and author_id = auth.uid() and discord_message_id is null
              and public.is_member() and public.can_see_task(task_id));

-- ───────────────────────── Rendszeresemények ─────────────────────────
create or replace function public.task_activity_events()
returns trigger language plpgsql security definer set search_path = public as $$
declare ev text; who uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    insert into public.task_activity (task_id, kind, source, event, author_id, meta)
    values (new.id, 'event', 'system', 'created', coalesce(who, new.created_by), jsonb_build_object('points', new.points));
  elsif new.status is distinct from old.status then
    ev := case
      when new.status = 'assigned' and old.status = 'open' then 'claimed'
      when new.status = 'review' then 'submitted'
      when new.status = 'done' then 'approved'
      when new.status = 'open' then 'released'
      else null end;  -- a javításra visszaküldést az értesítő írja be, az indoklással együtt
    if ev is not null then
      insert into public.task_activity (task_id, kind, source, event, author_id, meta)
      values (new.id, 'event', 'system', ev,
              case when ev in ('claimed', 'submitted') then coalesce(who, new.assignee) else who end,
              jsonb_build_object('assignee', coalesce(new.assignee, old.assignee), 'points', new.points));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists tasks_activity on public.tasks;
create trigger tasks_activity after insert or update of status on public.tasks
  for each row execute function public.task_activity_events();

create or replace function public.attachment_activity()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.task_activity (task_id, kind, source, event, author_id, body, meta)
  values (new.task_id, 'event', 'system', 'attachment', auth.uid(), new.name, jsonb_build_object('kind', new.kind, 'url', new.url));
  return new;
end $$;
drop trigger if exists attachments_activity on public.attachments;
create trigger attachments_activity after insert on public.attachments
  for each row execute function public.attachment_activity();

-- Portálon írt hozzászólás → Discord (a feldolgozó webhookon küldi a szálba)
create or replace function public.activity_to_outbox()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.source = 'portal' and new.kind = 'comment' then
    perform public.enqueue('activity.comment', jsonb_build_object('activity_id', new.id, 'task_id', new.task_id));
  end if;
  return new;
end $$;
drop trigger if exists activity_outbox on public.task_activity;
create trigger activity_outbox after insert on public.task_activity
  for each row execute function public.activity_to_outbox();

-- Törléskor a fórumposzt azonosítója is menjen az eseménnyel
create or replace function public.tasks_to_outbox()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.enqueue('task.created', jsonb_build_object('task_id', new.id, 'actor', auth.uid()));
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    perform public.enqueue(case
        when new.status = 'assigned' and old.status = 'open' then 'task.claimed'
        when new.status = 'review' then 'task.submitted'
        when new.status = 'done' then 'task.approved'
        when new.status = 'open' then 'task.released'
        else 'task.status' end,
      jsonb_build_object('task_id', new.id, 'from', old.status, 'to', new.status, 'assignee', coalesce(new.assignee, old.assignee), 'actor', auth.uid()));
  elsif tg_op = 'UPDATE' then
    perform public.enqueue('task.updated', jsonb_build_object('task_id', new.id, 'actor', auth.uid()));
  elsif tg_op = 'DELETE' then
    perform public.enqueue('task.deleted', jsonb_build_object('task_id', old.id, 'title', old.title, 'discord_channel_id', old.discord_channel_id, 'discord_message_id', old.discord_message_id, 'discord_thread_id', old.discord_thread_id, 'actor', auth.uid()));
  end if;
  return coalesce(new, old);
end $$;

-- ───────────────────────── Jogosultságok, realtime ─────────────────────────
grant select, insert on public.task_activity to authenticated;
grant all on public.task_activity, public.discord_webhooks to service_role;
revoke all on public.discord_webhooks from authenticated, anon;
grant execute on function public.can_see_task(uuid) to authenticated;
revoke execute on function public.task_activity_events(), public.attachment_activity(), public.activity_to_outbox() from authenticated, anon, public;
do $$ begin
  alter publication supabase_realtime add table public.task_activity;
exception when duplicate_object then null; end $$;

-- ───────────────────────── Discord → portál szinkron (percenként) ─────────────────────────
do $$ begin perform cron.unschedule('grid-discord-sync'); exception when others then null; end $$;
select cron.schedule('grid-discord-sync', '* * * * *', $$
  select net.http_post(
    url := replace((select value from public.internal_config where key = 'dispatch_url'), '/api/outbox/dispatch', '/api/discord/sync'),
    headers := jsonb_build_object('content-type', 'application/json', 'x-dispatch-secret', (select value from public.internal_config where key = 'dispatch_secret')),
    body := '{}'::jsonb)
  where exists (select 1 from public.tasks where discord_thread_id is not null and (status <> 'done' or done_at > now() - interval '2 days'))
    and exists (select 1 from public.internal_config where key = 'dispatch_url');
$$);
