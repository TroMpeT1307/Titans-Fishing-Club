export type Category = 'Senior' | 'Lady' | 'Junior' | 'Veteran' | 'Master';
export const CATEGORIES: Category[] = ['Senior', 'Lady', 'Junior', 'Veteran', 'Master'];

export interface Member {
  id: string;
  first_name: string;
  last_name: string;
  membership_no: string | null;
  category: Category;
  phone: string | null;
  email: string | null;
  active: boolean;
}

export interface Species {
  id: string;
  name: string;
  points_per_fish: number;
  points_per_kg: number;
  min_weight_kg: number;
  max_per_angler: number | null;
  active: boolean;
}

export type CompStatus = 'Planned' | 'In progress' | 'Completed';

export interface Competition {
  id: string;
  name: string;
  venue: string | null;
  comp_date: string; // yyyy-mm-dd
  status: CompStatus;
  notes: string | null;
  draw_type: DrawType | null;
  draw_species_id: string | null;
}

/** The prize category drawn for a competition */
export type DrawType = 'heaviest_bag' | 'biggest_fish' | 'most_fish';
export const DRAW_TYPES: { value: DrawType; label: string }[] = [
  { value: 'heaviest_bag', label: 'Heaviest bag' },
  { value: 'biggest_fish', label: 'Biggest fish' },
  { value: 'most_fish', label: 'Most fish' },
];

/** e.g. "Heaviest bag", "Biggest Mudfish", "Most Carp" */
export function drawLabel(type: DrawType | null, speciesName?: string | null): string {
  if (!type) return 'Not drawn yet';
  if (type === 'heaviest_bag') return speciesName ? `Heaviest bag of ${speciesName}` : 'Heaviest bag';
  if (type === 'biggest_fish') return `Biggest ${speciesName ?? 'fish'}`;
  return `Most ${speciesName ?? 'fish'}`;
}

export interface DrawResult {
  participant_id: string;
  competition_id: string;
  angler_name: string;
  is_guest: boolean;
  peg_no: string | null;
  /** kg for heaviest bag / biggest fish, number of fish for most fish */
  draw_value: number;
  draw_weight_kg: number;
}

export interface Participant {
  id: string;
  competition_id: string;
  member_id: string | null;
  guest_name: string | null;
  peg_no: string | null;
  draw_fish_kg: number | null;
}

export interface Catch {
  id: string;
  participant_id: string;
  species_id: string;
  fish_count: number;
  total_weight_kg: number;
  released: boolean;
  created_at: string;
}

export interface CompetitionResult {
  participant_id: string;
  competition_id: string;
  member_id: string | null;
  angler_name: string;
  is_guest: boolean;
  category: Category | null;
  peg_no: string | null;
  fish_count: number;
  total_weight_kg: number;
  points: number;
}

export const COMMITTEE_ROLES = [
  'Chairman', 'Vice-Chairman', 'Secretary', 'Treasurer',
  'Captain', 'Weigh Master', 'Additional Member',
];

/** A committee position as stored (for editing) */
export interface CommitteeRow {
  id: string;
  member_id: string;
  role: string;
  sort_order: number;
  show_phone: boolean;
  show_email: boolean;
}

/** A committee position as the public sees it */
export interface CommitteePublic {
  id: string;
  role: string;
  sort_order: number;
  name: string;
  phone: string | null;
  email: string | null;
}

/** A record fish entered by the committee */
export interface RecordFish {
  id: string;
  species_id: string;
  member_id: string;
  competition_id: string | null;
  weight_kg: number;
  caught_on: string; // yyyy-mm-dd
  venue: string | null;
  notes: string | null;
}

/** The record holder for a species (for a year, or all-time) */
export interface ClubRecord {
  season: number;
  species_id: string;
  species_name: string;
  member_id: string;
  angler_name: string;
  weight_kg: number;
  caught_on: string;
  competition_id: string | null;
  competition_name: string | null;
  venue: string | null;
  source: 'claimed' | 'weigh-in' | 'draw';
}

export interface SeasonRow {
  season: number;
  member_id: string;
  angler_name: string;
  category: Category;
  comps_fished: number;
  fish_count: number;
  total_weight_kg: number;
  points: number;
}
