begin;

create table public.crew_roster (
  name text not null check (length(name) between 1 and 100 and name = btrim(name)),
  name_key text generated always as (lower(name)) stored primary key
);

alter table public.crew_roster enable row level security;
revoke all on public.crew_roster from public, anon, authenticated;
grant select, insert on public.crew_roster to authenticated;

create policy "Employees can read the crew roster"
on public.crew_roster for select to authenticated
using (exists (
  select 1 from public.profiles
  where id = (select auth.uid()) and role in ('admin', 'office', 'technician')
));

create policy "Employees can add to the crew roster"
on public.crew_roster for insert to authenticated
with check (exists (
  select 1 from public.profiles
  where id = (select auth.uid()) and role in ('admin', 'office', 'technician')
));

commit;
