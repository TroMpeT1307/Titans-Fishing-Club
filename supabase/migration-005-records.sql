-- =====================================================================
-- Migration 005 – club records (biggest fish per species, per year and all-time)
-- Records come from three places:
--   1. a weigh-in line with exactly 1 fish (its weight is that fish's weight)
--   2. the "biggest fish" draw, when the draw names a species
--   3. record fish entered by the committee (weighed on its own as a record claim)
-- Members only: guests don't hold club records.
-- Run ONCE: Supabase → SQL Editor → New query → paste → Run
-- =====================================================================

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
