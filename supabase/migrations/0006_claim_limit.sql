-- Grid Project · 0006: egy ember egyszerre legfeljebb N taskot birtokolhat (beállítható, alapból 2)
alter table public.app_settings add column if not exists max_active_per_editor int not null default 2 check (max_active_per_editor between 1 and 50);

-- Minden elvállalási útvonalra érvényes (portál, Discord gomb, lead általi kiosztás):
-- ha a vállalónál már van max_active_per_editor folyamatban lévő (elvállalt vagy ellenőrzésre váró) task, nem vállalhat újat.
create or replace function public.enforce_claim_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare lim int; cnt int;
begin
  if new.assignee is not null and new.status in ('assigned', 'review')
     and (tg_op = 'INSERT' or old.assignee is distinct from new.assignee or old.status not in ('assigned', 'review')) then
    select max_active_per_editor into lim from public.app_settings where id = 1;
    select count(*) into cnt from public.tasks
     where assignee = new.assignee and status in ('assigned', 'review') and id <> new.id;
    if cnt >= coalesce(lim, 2) then
      raise exception 'claim_limit:%', coalesce(lim, 2);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists tasks_claim_limit on public.tasks;
create trigger tasks_claim_limit before insert or update of status, assignee on public.tasks
  for each row execute function public.enforce_claim_limit();
revoke execute on function public.enforce_claim_limit() from authenticated, anon, public;
