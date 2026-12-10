-- =====================================================================
-- Migration 004 – the drawn prize category per competition
--   heaviest_bag : most kg              (all fish, or one species)
--   biggest_fish : heaviest single fish (any species, or one species)
--   most_fish    : most fish            (all fish, or one species)
-- Run ONCE: Supabase → SQL Editor → New query → paste → Run
-- =====================================================================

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
