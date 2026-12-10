-- =====================================================================
-- Migration 002 – club scoring rules and bag limits
-- Run ONCE on a database that was set up with the first schema.sql:
-- Supabase → SQL Editor → New query → paste → Run
-- (Safe to run again. Also removes the length columns from an earlier draft.)
-- =====================================================================

-- Bag limit per angler per competition
alter table species add column if not exists max_per_angler int check (max_per_angler > 0);

-- Club scoring: 10 pts per fish + 10 pts per kg for every species
alter table species alter column points_per_fish set default 10;
alter table species alter column points_per_kg   set default 10;
update species set points_per_fish = 10, points_per_kg = 10;

-- Split yellowfish into smallmouth (max 10 per angler) and largemouth
update species set name = 'Smallmouth Yellowfish'
  where name = 'Yellowfish'
    and not exists (select 1 from species where name = 'Smallmouth Yellowfish');
insert into species (name) values ('Smallmouth Yellowfish'), ('Largemouth Yellowfish')
  on conflict (name) do nothing;
update species set max_per_angler = 10 where name = 'Smallmouth Yellowfish';

-- Enforce bag limits in the database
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

-- Scoring view (no length rule)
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

-- Remove length columns if the earlier draft of this migration added them
alter table catches drop column if exists length_cm;
alter table species drop column if exists min_length_cm;
