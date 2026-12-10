import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { SupabaseService } from '../../core/supabase.service';
import { ClubRecord, Competition, Member, RecordFish, Species } from '../../core/models';

/** Public club records: biggest fish per species for a year, or all-time. Committee can add record fish. */
@Component({
  selector: 'app-records',
  imports: [FormsModule, DatePipe, DecimalPipe, RouterLink],
  templateUrl: './records.component.html',
})
export class RecordsComponent implements OnInit {
  private data = inject(DataService);
  private sb = inject(SupabaseService);

  loggedIn = computed(() => !!this.sb.session());
  thisYear = new Date().getFullYear();
  years = [this.thisYear, this.thisYear - 1, this.thisYear - 2, this.thisYear - 3];
  season = signal<number | null>(this.thisYear);

  records = signal<ClubRecord[]>([]);
  species = signal<Species[]>([]);
  members = signal<Member[]>([]);
  comps = signal<Competition[]>([]);
  claimed = signal<RecordFish[]>([]);
  draft = signal<Partial<RecordFish> | null>(null);
  error = signal('');
  msg = signal('');

  /** One card per active species, plus any species that holds a record but is now hidden */
  board = computed(() => {
    const bySpecies = new Map(this.records().map((r) => [r.species_id, r]));
    const rows = this.species()
      .filter((s) => s.active || bySpecies.has(s.id))
      .map((s) => ({ species: s.name, rec: bySpecies.get(s.id) ?? null }));
    // records first (heaviest first), then species without one
    return rows.sort((a, b) =>
      (b.rec ? Number(b.rec.weight_kg) : -1) - (a.rec ? Number(a.rec.weight_kg) : -1) || a.species.localeCompare(b.species));
  });

  async ngOnInit() {
    try { this.species.set(await this.data.species(true)); } catch (e) { this.flash((e as Error).message); }
    await this.load();
  }

  async load() {
    try {
      this.records.set(await this.data.clubRecords(this.season()));
      if (this.loggedIn()) this.claimed.set(await this.data.recordFish(this.season()));
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  async openForm() {
    this.error.set('');
    try {
      if (!this.members().length) this.members.set(await this.data.members());
      if (!this.comps().length) this.comps.set(await this.data.competitions());
    } catch (e) {
      this.flash((e as Error).message);
      return;
    }
    this.draft.set({
      species_id: '', member_id: '', weight_kg: undefined, competition_id: null,
      caught_on: new Date().toLocaleDateString('en-CA'), venue: '', notes: '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Picking a competition fills in its date and venue */
  pickComp(id: string | null) {
    const c = this.comps().find((x) => x.id === id);
    const d = this.draft();
    if (c && d) { d.caught_on = c.comp_date; d.venue = c.venue ?? d.venue; }
  }

  async save() {
    const d = this.draft();
    if (!d?.species_id || !d.member_id || !d.weight_kg || d.weight_kg <= 0 || !d.caught_on) {
      this.error.set('Fill in species, angler, weight and date');
      return;
    }
    try {
      await this.data.saveRecordFish({
        ...d,
        weight_kg: Math.round(d.weight_kg * 1000) / 1000,
        venue: d.venue?.trim() || null,
        notes: d.notes?.trim() || null,
      });
      this.draft.set(null);
      await this.load();
      this.flash('Record fish saved');
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  async remove(f: RecordFish) {
    if (!confirm(`Delete ${this.speciesName(f.species_id)} ${f.weight_kg} kg by ${this.memberName(f.member_id)}?`)) return;
    try {
      await this.data.deleteRecordFish(f.id);
      await this.load();
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  speciesName(id: string) { return this.species().find((s) => s.id === id)?.name ?? '?'; }
  memberName(id: string) {
    const m = this.members().find((x) => x.id === id);
    return m ? `${m.first_name} ${m.last_name}` : 'Member';
  }

  private flash(m: string) {
    this.msg.set(m);
    setTimeout(() => this.msg.set(''), 2500);
  }
}
