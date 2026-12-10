begin;

create table public.job_information_sheets (
  job_key text not null check (length(job_key) between 1 and 1024),
  sheet_type text not null check (sheet_type in ('customer', 'job')),
  form_data jsonb not null check (
    jsonb_typeof(form_data) = 'object' and octet_length(form_data::text) <= 32768
  ),
  revision integer not null default 1 check (revision > 0),
  primary key (job_key, sheet_type)
);

alter table public.job_information_sheets enable row level security;
revoke all on public.job_information_sheets from public, anon, authenticated;
grant select, insert, update on public.job_information_sheets to authenticated;

create policy "Employees can read information sheets"
on public.job_information_sheets for select to authenticated
using (exists (
  select 1 from public.profiles
  where id = (select auth.uid()) and role in ('admin', 'office', 'technician')
));

create policy "Employees can create information sheets"
on public.job_information_sheets for insert to authenticated
with check (exists (
  select 1 from public.profiles
  where id = (select auth.uid()) and role in ('admin', 'office', 'technician')
));

create policy "Employees can update information sheets"
on public.job_information_sheets for update to authenticated
using (exists (
  select 1 from public.profiles
  where id = (select auth.uid()) and role in ('admin', 'office', 'technician')
));

commit;
