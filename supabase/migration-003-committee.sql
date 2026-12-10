-- =====================================================================
-- Migration 003 – committee
-- Run ONCE: Supabase → SQL Editor → New query → paste → Run
-- =====================================================================

create table if not exists committee (
  id         uuid primary key default gen_random_uuid(),
  member_id  uuid not null references members(id) on delete cascade,
  role       text not null,
  sort_order int  not null default 0,
  show_phone boolean not null default false,   -- show their cell number on the public page?
  show_email boolean not null default false,   -- show their email on the public page?
  created_at timestamptz not null default now()
);

alter table committee enable row level security;
drop policy if exists "auth full access" on committee;
create policy "auth full access" on committee for all to authenticated using (true) with check (true);
grant select, insert, update, delete on committee to authenticated;

-- What the public sees: role + name, and contact details only if ticked
create or replace view committee_public as
select
  c.id,
  c.role,
  c.sort_order,
  m.first_name || ' ' || m.last_name           as name,
  case when c.show_phone then m.phone end       as phone,
  case when c.show_email then m.email end       as email
from committee c
join members m on m.id = c.member_id
where m.active;

grant select on committee_public to anon, authenticated;
