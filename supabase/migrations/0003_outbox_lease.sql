-- Grid Project · 0003: az eseménysor egy sorát egyszerre csak egy feldolgozó vehesse fel (bérlet),
-- és a task "módosult" esemény csak tartalmi változásra jöjjön, a belső (Discord/Drive) mezőkre ne.
alter table public.outbox add column if not exists locked_until timestamptz;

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
  elsif tg_op = 'UPDATE' and (new.title, new.brief_html, new.points, new.deadline, new.category, new.figma_url, new.assignee)
                          is distinct from (old.title, old.brief_html, old.points, old.deadline, old.category, old.figma_url, old.assignee) then
    perform public.enqueue('task.updated', jsonb_build_object('task_id', new.id, 'actor', auth.uid()));
  elsif tg_op = 'DELETE' then
    perform public.enqueue('task.deleted', jsonb_build_object('task_id', old.id, 'title', old.title, 'discord_channel_id', old.discord_channel_id, 'discord_message_id', old.discord_message_id, 'discord_thread_id', old.discord_thread_id, 'actor', auth.uid()));
  end if;
  return coalesce(new, old);
end $$;
