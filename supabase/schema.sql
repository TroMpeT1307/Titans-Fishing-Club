-- =====================================================================
-- Fishing Club – database schema (Supabase / PostgreSQL)
-- Fresh install: Dashboard → SQL Editor → New query → paste → Run
-- (Already ran an older version? Run migration-002-scoring-rules.sql instead.)
-- =====================================================================

-- ---------- Members ----------
create table if not exists members (
  id            uuid primary key default gen_random_uuid(),
  first_name    text not null,
  last_name     text not null,
  membership_no text unique,              -- club / SAFBAF registration no.
  category      text not null default 'Senior'
                check (category in ('Senior','Lady','Junior','Veteran','Master')),
  phone         text,
  email         text,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

-- ---------- Fish species + scoring rules ----------
-- Points for a catch line = fish_count * points_per_fish + total_weight_kg * points_per_kg
--   club default: 10 pts per fish + 10 pts per kg  (800 g fish = 10 + 8 = 18 pts)
-- min_weight_kg  : fish lighter than this score 0
-- max_per_angler : if set, bag limit per angler per competition
create table if not exists species (
  id              uuid primary key default gen_random_uuid(),
  name            text not null unique,
  points_per_fish numeric(8,2) not null default 10,
  points_per_kg   numeric(8,2) not null default 10,
  min_weight_kg   numeric(8,3) not null default 0,
  max_per_angler  int check (max_per_angler > 0),
  active          boolean not null default true
);

insert into species (name, max_per_angler) values
  ('Carp',                  null),
  ('Grass Carp',            null),
  ('Barbel (Catfish)',      null),
  ('Smallmouth Yellowfish', 10),
  ('Largemouth Yellowfish', null),
  ('Mudfish',               null),
  ('Tilapia / Kurper',      null),
  ('Bass',                  null),
  ('Other',                 null)
on conflict (name) do nothing;

-- ---------- Competitions ----------
create table if not exists competitions (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  venue      text,
  comp_date  date not null,
  status     text not null default 'Planned'
             check (status in ('Planned','In progress','Completed')),
  notes      text,
  created_at timestamptz not null default now()
);

-- ---------- Attendance (members AND guests) ----------
create table if not exists participants (
  id             uuid primary key default gen_random_uuid(),
  competition_id uuid not null references competitions(id) on delete cascade,
  member_id      uuid references members(id) on delete restrict,
  guest_name     text,
  peg_no         text,
  created_at     timestamptz not null default now(),
  -- exactly one of member / guest
  check ((member_id is not null) <> (guest_name is not null and length(trim(guest_name)) > 0)),
  unique (competition_id, member_id)
);

-- ---------- Catches ----------
-- One line = N fish of one species with their combined weight.
create table if not exists catches (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references participants(id) on delete cascade,
  species_id      uuid not null references species(id),
  fish_count      int not null default 1 check (fish_count > 0),
  total_weight_kg numeric(8,3) not null check (total_weight_kg >= 0),
  released        boolean not null default true,
  created_at      timestamptz not null default now()
);

create index if not exists idx_participants_comp on participants(competition_id);
create index if not exists idx_catches_participant on catches(participant_id);

-- ---------- Enforce bag limits in the database ----------
create or replace function check_catch_rules() returns trigger
language plpgsql as $$
declare
  s species%rowtype;
  already int;
begin
  select * into s from species where id = new.species_id;

  if s.max_per_angler is not null then
    select coalesce(sum(fish_count), 0) into already
    from catches
    where participant_id = new.participant_id
      and species_id = new.species_id
      and id <> new.id;
    if already + new.fish_count > s.max_per_angler then
      raise exception 'Limit is % % per angler – this angler already has %',
        s.max_per_angler, s.name, already;
    end if;
  end if;

  return new;
end $$;

drop trigger if exists trg_check_catch_rules on catches;
create trigger trg_check_catch_rules
  before insert or update on catches
  for each row execute function check_catch_rules();

-- ---------- Results per angler per competition ----------
create or replace view competition_results as
select
  p.id              as participant_id,
  p.competition_id,
  p.member_id,
  coalesce(m.first_name || ' ' || m.last_name, p.guest_name) as angler_name,
  (p.member_id is null) as is_guest,
  m.category,
  p.peg_no,
  coalesce(sum(c.fish_count), 0)::int                   as fish_count,
  coalesce(sum(c.total_weight_kg), 0)::numeric(10,3)    as total_weight_kg,
  coalesce(sum(
    case when c.total_weight_kg / c.fish_count >= s.min_weight_kg
         then c.fish_count * s.points_per_fish + c.total_weight_kg * s.points_per_kg
         else 0 end
  ), 0)::numeric(10,2)                                  as points
from participants p
left join members m on m.id = p.member_id
left join catches c on c.participant_id = p.id
left join species s on s.id = c.species_id
group by p.id, m.first_name, m.last_name, m.category;

-- ---------- Year-to-date leaderboard (members only, guests excluded) ----------
create or replace view season_leaderboard as
select
  extract(year from comp.comp_date)::int as season,
  r.member_id,
  r.angler_name,
  r.category,
  count(distinct r.competition_id)::int  as comps_fished,
  sum(r.fish_count)::int                 as fish_count,
  sum(r.total_weight_kg)::numeric(10,3)  as total_weight_kg,
  sum(r.points)::numeric(10,2)           as points
from competition_results r
join competitions comp on comp.id = r.competition_id
where r.member_id is not null
group by season, r.member_id, r.angler_name, r.category;

-- ---------- Security (Row Level Security) ----------
-- Logged-in committee users can read & write everything.
-- Anyone (not logged in) can only see the leaderboards & competition list.
alter table members      enable row level security;
alter table species      enable row level security;
alter table competitions enable row level security;
alter table participants enable row level security;
alter table catches      enable row level security;

do $$
declare t text;
begin
  foreach t in array array['members','species','competitions','participants','catches'] loop
    execute format('drop policy if exists "auth full access" on %I', t);
    execute format('create policy "auth full access" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

drop policy if exists "public read competitions" on competitions;
create policy "public read competitions" on competitions for select to anon using (true);

-- Table privileges (newer Supabase projects don't grant these automatically)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete
  on members, species, competitions, participants, catches to authenticated;
grant select on competitions to anon;
grant select on competition_results, season_leaderboard to anon, authenticated;

-- ---------- Committee ----------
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

-- ---------- Draw prize per competition ----------
alter table competitions add column if not exists draw_type text
  check (draw_type in ('heaviest_bag', 'biggest_fish', 'most_fish'));
alter table competitions add column if not exists draw_species_id uuid
  references species(id) on delete set null;

-- Biggest single fish per angler (only captured when the draw is "biggest fish")
alter table participants add column if not exists draw_fish_kg numeric(8,3)
  check (draw_fish_kg > 0);

-- Ranking for the draw, per angler (guests included – they can win on the day)
create or replace view competition_draw_results as
select
  p.id             as participant_id,
  p.competition_id,
  coalesce(m.first_name || ' ' || m.last_name, p.guest_name) as angler_name,
  (p.member_id is null) as is_guest,
  p.peg_no,
  (case comp.draw_type
     when 'heaviest_bag' then coalesce(sum(c.total_weight_kg)
          filter (where comp.draw_species_id is null or c.species_id = comp.draw_species_id), 0)
     when 'most_fish'    then coalesce(sum(c.fish_count)
          filter (where comp.draw_species_id is null or c.species_id = comp.draw_species_id), 0)
     when 'biggest_fish' then coalesce(p.draw_fish_kg, 0)
   end)::numeric(10,3) as draw_value,
  -- weight of the qualifying fish: tie-breaker for "most fish"
  coalesce(sum(c.total_weight_kg)
    filter (where comp.draw_species_id is null or c.species_id = comp.draw_species_id), 0)::numeric(10,3)
    as draw_weight_kg
from participants p
join competitions comp on comp.id = p.competition_id
left join members m on m.id = p.member_id
left join catches c on c.participant_id = p.id
where comp.draw_type is not null
group by p.id, comp.id, m.id;

grant select on competition_draw_results to anon, authenticated;

-- The public pages need species names (to show e.g. "Biggest Mudfish")
drop policy if exists "public read species" on species;
create policy "public read species" on species for select to anon using (true);
grant select on species to anon;

-- ---------- Club records ----------
create table if not exists record_fish (
  id             uuid primary key default gen_random_uuid(),
  species_id     uuid not null references species(id),
  member_id      uuid not null references members(id) on delete cascade,
  competition_id uuid references competitions(id) on delete set null,
  weight_kg      numeric(8,3) not null check (weight_kg > 0),
  caught_on      date not null,
  venue          text,
  notes          text,
  created_at     timestamptz not null default now()
);

alter table record_fish enable row level security;
drop policy if exists "auth full access" on record_fish;
create policy "auth full access" on record_fish for all to authenticated using (true) with check (true);
grant select, insert, update, delete on record_fish to authenticated;

-- Every single fish with a known weight, from all three sources
create or replace view record_candidates as
select 'claimed'::text as source, rf.species_id, rf.member_id, rf.weight_kg,
       rf.caught_on, rf.competition_id, coalesce(rf.venue, comp.venue) as venue
from record_fish rf
left join competitions comp on comp.id = rf.competition_id
union all
select 'weigh-in', c.species_id, p.member_id, c.total_weight_kg,
       comp.comp_date, comp.id, comp.venue
from catches c
join participants p  on p.id = c.participant_id
join competitions comp on comp.id = p.competition_id
where c.fish_count = 1 and p.member_id is not null
union all
select 'draw', comp.draw_species_id, p.member_id, p.draw_fish_kg,
       comp.comp_date, comp.id, comp.venue
from participants p
join competitions comp on comp.id = p.competition_id
where comp.draw_type = 'biggest_fish' and comp.draw_species_id is not null
  and p.draw_fish_kg is not null and p.member_id is not null;

create or replace view record_candidates_named as
select rc.*,
       extract(year from rc.caught_on)::int     as season,
       s.name                                  as species_name,
       m.first_name || ' ' || m.last_name      as angler_name,
       comp.name                               as competition_name
from record_candidates rc
join species s  on s.id = rc.species_id
join members m  on m.id = rc.member_id
left join competitions comp on comp.id = rc.competition_id;

-- Biggest fish per species per year (ties: the first one caught holds the record)
create or replace view club_records as
select distinct on (season, species_id)
  season, species_id, species_name, member_id, angler_name, weight_kg,
  caught_on, competition_id, competition_name, venue, source
from record_candidates_named
order by season, species_id, weight_kg desc, caught_on asc;

-- Biggest fish per species ever
create or replace view club_records_all_time as
select distinct on (species_id)
  season, species_id, species_name, member_id, angler_name, weight_kg,
  caught_on, competition_id, competition_name, venue, source
from record_candidates_named
order by species_id, weight_kg desc, caught_on asc;

grant select on club_records, club_records_all_time to anon, authenticated;
