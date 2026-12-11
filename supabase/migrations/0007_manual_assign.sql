-- Grid Project · 0007: kézi kiosztás (lead adja egy editornak), átadás másik editornak

-- Lead kioszt egy szabad taskot, vagy egy folyamatban lévőt átad másnak.
-- A limit (0006) itt is érvényes; a Discord poszt az értesítőben költözik a megfelelő fórumba.
create or replace function public.assign_task(p_task uuid, p_user uuid)
returns public.tasks language plpgsql security definer set search_path = public as $$
declare t public.tasks; target public.profiles;
begin
  if not public.is_lead() then raise exception 'not_allowed'; end if;
  select * into target from public.profiles where id = p_user;
  if target.id is null or target.status <> 'approved' or target.role <> 'editor' then raise exception 'bad_assignee'; end if;
  update public.tasks
     set assignee = p_user,
         status = case when status = 'open' then 'assigned'::task_status else status end,
         claimed_at = case when status = 'open' then now() else claimed_at end,
         updated_at = now()
   where id = p_task and status in ('open', 'assigned', 'review') and assignee is distinct from p_user
   returning * into t;
  if not found then raise exception 'not_allowed'; end if;
  return t;
end $$;
grant execute on function public.assign_task(uuid, uuid) to authenticated;

-- Aktivitás: külön esemény, ha nem maga vállalta, hanem egy lead osztotta ki vagy adta át
create or replace function public.task_activity_events()
returns trigger language plpgsql security definer set search_path = public as $$
declare ev text; who uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    insert into public.task_activity (task_id, kind, source, event, author_id, meta)
    values (new.id, 'event', 'system', 'created', coalesce(who, new.created_by), jsonb_build_object('points', new.points));
  elsif new.status is distinct from old.status then
    ev := case
      when new.status = 'assigned' and old.status = 'open' then case when who is not null and who <> new.assignee then 'assigned' else 'claimed' end
      when new.status = 'review' then 'submitted'
      when new.status = 'done' then 'approved'
      when new.status = 'open' then 'released'
      else null end;  -- a javításra visszaküldést az értesítő írja be, az indoklással együtt
    if ev is not null then
      insert into public.task_activity (task_id, kind, source, event, author_id, meta)
      values (new.id, 'event', 'system', ev,
              case when ev in ('claimed', 'submitted') then coalesce(who, new.assignee) else who end,
              jsonb_build_object('assignee', coalesce(new.assignee, old.assignee), 'from', old.assignee, 'points', new.points));
    end if;
  elsif new.assignee is distinct from old.assignee and new.assignee is not null then
    insert into public.task_activity (task_id, kind, source, event, author_id, meta)
    values (new.id, 'event', 'system', 'assigned', who, jsonb_build_object('assignee', new.assignee, 'from', old.assignee, 'points', new.points));
  end if;
  return new;
end $$;
drop trigger if exists tasks_activity on public.tasks;
create trigger tasks_activity after insert or update of status, assignee on public.tasks
  for each row execute function public.task_activity_events();
