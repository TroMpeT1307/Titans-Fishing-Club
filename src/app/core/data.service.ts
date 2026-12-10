import { Injectable, inject } from '@angular/core';
import { SupabaseService, unwrap } from './supabase.service';
import {
  Catch, ClubRecord, CommitteePublic, RecordFish, DrawResult, CommitteeRow, Competition, CompetitionResult, Member, Participant, SeasonRow, Species,
} from './models';

/** All database access lives here so pages stay simple. */
@Injectable({ providedIn: 'root' })
export class DataService {
  private db = inject(SupabaseService).client;

  // ---------- Members ----------
  async members(includeInactive = false): Promise<Member[]> {
    let q = this.db.from('members').select('*').order('first_name').order('last_name');
    if (!includeInactive) q = q.eq('active', true);
    return unwrap(await q);
  }
  async saveMember(m: Partial<Member>): Promise<void> {
    const { id, ...rest } = m;
    unwrap(id
      ? await this.db.from('members').update(rest).eq('id', id)
      : await this.db.from('members').insert(rest));
  }

  // ---------- Species ----------
  async species(includeInactive = false): Promise<Species[]> {
    let q = this.db.from('species').select('*').order('name');
    if (!includeInactive) q = q.eq('active', true);
    return unwrap(await q);
  }
  async saveSpecies(s: Partial<Species>): Promise<void> {
    const { id, ...rest } = s;
    unwrap(id
      ? await this.db.from('species').update(rest).eq('id', id)
      : await this.db.from('species').insert(rest));
  }

  async deleteSpecies(id: string): Promise<void> {
    unwrap(await this.db.from('species').delete().eq('id', id));
  }
  /** Number of catch lines that use this species (0 = safe to delete) */
  async speciesCatchCount(id: string): Promise<number> {
    const { count, error } = await this.db.from('catches')
      .select('id', { count: 'exact', head: true }).eq('species_id', id);
    if (error) throw new Error(error.message);
    return count ?? 0;
  }

  // ---------- Competitions ----------
  async competitions(year?: number): Promise<Competition[]> {
    let q = this.db.from('competitions').select('*').order('comp_date', { ascending: false });
    if (year) q = q.gte('comp_date', `${year}-01-01`).lte('comp_date', `${year}-12-31`);
    return unwrap(await q);
  }
  /** Events on or after the given date (yyyy-mm-dd), soonest first */
  async upcomingCompetitions(fromDate: string): Promise<Competition[]> {
    return unwrap(await this.db.from('competitions').select('*')
      .gte('comp_date', fromDate).order('comp_date'));
  }
  async competition(id: string): Promise<Competition> {
    return unwrap(await this.db.from('competitions').select('*').eq('id', id).single());
  }
  async saveCompetition(c: Partial<Competition>): Promise<string> {
    const { id, ...rest } = c;
    if (id) {
      unwrap(await this.db.from('competitions').update(rest).eq('id', id));
      return id;
    }
    const row = unwrap(await this.db.from('competitions').insert(rest).select('id').single()) as { id: string };
    return row.id;
  }
  async deleteCompetition(id: string): Promise<void> {
    unwrap(await this.db.from('competitions').delete().eq('id', id));
  }

  // ---------- Attendance ----------
  async participants(competitionId: string): Promise<Participant[]> {
    return unwrap(await this.db.from('participants').select('*').eq('competition_id', competitionId));
  }
  async addMemberToComp(competitionId: string, memberId: string): Promise<void> {
    unwrap(await this.db.from('participants').insert({ competition_id: competitionId, member_id: memberId }));
  }
  async addGuestToComp(competitionId: string, guestName: string): Promise<void> {
    unwrap(await this.db.from('participants').insert({ competition_id: competitionId, guest_name: guestName.trim() }));
  }
  async setPeg(participantId: string, peg: string): Promise<void> {
    unwrap(await this.db.from('participants').update({ peg_no: peg || null }).eq('id', participantId));
  }
  /** Biggest single fish for the draw (null clears it) */
  async setDrawFish(participantId: string, kg: number | null): Promise<void> {
    unwrap(await this.db.from('participants').update({ draw_fish_kg: kg }).eq('id', participantId));
  }
  async removeParticipant(participantId: string): Promise<void> {
    unwrap(await this.db.from('participants').delete().eq('id', participantId));
  }

  // ---------- Catches ----------
  async catches(participantIds: string[]): Promise<Catch[]> {
    if (!participantIds.length) return [];
    return unwrap(await this.db.from('catches').select('*')
      .in('participant_id', participantIds).order('created_at'));
  }
  async addCatch(c: Omit<Catch, 'id' | 'created_at'>): Promise<Catch> {
    return unwrap(await this.db.from('catches').insert(c).select().single()) as Catch;
  }
  async updateCatch(id: string, patch: Partial<Catch>): Promise<void> {
    unwrap(await this.db.from('catches').update(patch).eq('id', id));
  }
  async deleteCatch(id: string): Promise<void> {
    unwrap(await this.db.from('catches').delete().eq('id', id));
  }

  // ---------- Committee ----------
  async committeePublic(): Promise<CommitteePublic[]> {
    return unwrap(await this.db.from('committee_public').select('*')
      .order('sort_order').order('role'));
  }
  async committeeRows(): Promise<CommitteeRow[]> {
    return unwrap(await this.db.from('committee').select('*').order('sort_order').order('role'));
  }
  async saveCommittee(c: Partial<CommitteeRow>): Promise<void> {
    const { id, ...rest } = c;
    unwrap(id
      ? await this.db.from('committee').update(rest).eq('id', id)
      : await this.db.from('committee').insert(rest));
  }
  async deleteCommittee(id: string): Promise<void> {
    unwrap(await this.db.from('committee').delete().eq('id', id));
  }

  // ---------- Club records ----------
  /** Record holders per species: for a season, or all-time when season is null */
  async clubRecords(season: number | null): Promise<ClubRecord[]> {
    const q = season === null
      ? this.db.from('club_records_all_time').select('*')
      : this.db.from('club_records').select('*').eq('season', season);
    return unwrap(await q.order('species_name'));
  }
  async recordFish(season: number | null): Promise<RecordFish[]> {
    let q = this.db.from('record_fish').select('*').order('caught_on', { ascending: false });
    if (season !== null) q = q.gte('caught_on', `${season}-01-01`).lte('caught_on', `${season}-12-31`);
    return unwrap(await q);
  }
  async saveRecordFish(r: Partial<RecordFish>): Promise<void> {
    const { id, ...rest } = r;
    unwrap(id
      ? await this.db.from('record_fish').update(rest).eq('id', id)
      : await this.db.from('record_fish').insert(rest));
  }
  async deleteRecordFish(id: string): Promise<void> {
    unwrap(await this.db.from('record_fish').delete().eq('id', id));
  }

  // ---------- Results ----------
  async competitionResults(competitionId: string): Promise<CompetitionResult[]> {
    return unwrap(await this.db.from('competition_results').select('*')
      .eq('competition_id', competitionId)
      .order('points', { ascending: false })
      .order('total_weight_kg', { ascending: false }));
  }
  /** Draw ranking for a comp: best first, only anglers who qualify */
  async drawResults(competitionId: string): Promise<DrawResult[]> {
    return unwrap(await this.db.from('competition_draw_results').select('*')
      .eq('competition_id', competitionId).gt('draw_value', 0)
      .order('draw_value', { ascending: false })
      .order('draw_weight_kg', { ascending: false }));
  }
  async seasonLeaderboard(season: number): Promise<SeasonRow[]> {
    return unwrap(await this.db.from('season_leaderboard').select('*')
      .eq('season', season)
      .order('points', { ascending: false })
      .order('total_weight_kg', { ascending: false }));
  }
}
