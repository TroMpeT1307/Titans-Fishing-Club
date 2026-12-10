import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import {
  Catch, Competition, CompetitionResult, CompStatus, DRAW_TYPES, DrawResult, DrawType, Member, Participant, Species,
} from '../../core/models';
import { DrawResultsComponent } from '../../shared/draw-results.component';

type Tab = 'attendance' | 'weighin' | 'results';

@Component({
  selector: 'app-competition-day',
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe, DrawResultsComponent],
  templateUrl: './competition-day.component.html',
})
export class CompetitionDayComponent implements OnInit {
  private data = inject(DataService);
  private router = inject(Router);

  /** Route param :id (bound via withComponentInputBinding) */
  id = input.required<string>();

  tab = signal<Tab>('attendance');
  comp = signal<Competition | null>(null);
  members = signal<Member[]>([]);
  species = signal<Species[]>([]);
  participants = signal<Participant[]>([]);
  catches = signal<Catch[]>([]);
  results = signal<CompetitionResult[]>([]);
  drawResults = signal<DrawResult[]>([]);
  drawTypes = DRAW_TYPES;
  memberSearch = signal('');
  toast = signal('');
  statuses: CompStatus[] = ['Planned', 'In progress', 'Completed'];

  guestName = '';

  // --- weigh sheet state ---
  /** Weights are captured in kg */
  unit = signal<'g' | 'kg'>('kg');
  /** The angler currently being weighed */
  anglerId = signal('');
  /** The sheet for the current angler: per species, number of fish + total weight (in the chosen unit) */
  drafts: Record<string, { count: number | null; weight: number | null }> = {};
  /** Which angler the drafts belong to */
  private draftsFor = '';
  saving = signal(0);
  /** Biggest single fish typed for the draw (kg), when the draw is "biggest fish" */
  drawFish: number | null = null;

  // --- lookups ---
  private memberById = computed(() => new Map(this.members().map((m) => [m.id, m])));
  private speciesById = computed(() => new Map(this.species().map((s) => [s.id, s])));
  private participantByMember = computed(
    () => new Map(this.participants().filter((p) => p.member_id).map((p) => [p.member_id!, p])),
  );

  guests = computed(() => this.participants().filter((p) => !p.member_id));

  filteredMembers = computed(() => {
    const s = this.memberSearch().toLowerCase();
    return this.members().filter((m) => `${m.first_name} ${m.last_name}`.toLowerCase().includes(s));
  });

  /** Everyone present, in peg order (anglers without a peg last, by name) — the weigh master's walking order */
  anglers = computed(() =>
    this.participants()
      .map((p) => ({ id: p.id, name: this.nameOf(p), guest: !p.member_id, peg: p.peg_no }))
      .sort((a, b) => {
        if (a.peg && b.peg) return a.peg.localeCompare(b.peg, undefined, { numeric: true });
        if (a.peg) return -1;
        if (b.peg) return 1;
        return a.name.localeCompare(b.name);
      }),
  );

  anglerIndex = computed(() => Math.max(0, this.anglers().findIndex((a) => a.id === this.anglerId())));
  currentAngler = computed(() => this.anglers()[this.anglerIndex()]);
  private currentLines = computed(() => {
    const id = this.currentAngler()?.id;
    return this.catches().filter((c) => c.participant_id === id);
  });

  totals = computed(() => {
    const c = this.catches();
    return {
      anglers: this.participants().length,
      guests: this.guests().length,
      fish: c.reduce((n, x) => n + x.fish_count, 0),
      kg: c.reduce((n, x) => n + Number(x.total_weight_kg), 0),
    };
  });

  async ngOnInit() {
    try {
      const [comp, members, species] = await Promise.all([
        this.data.competition(this.id()),
        this.data.members(),
        this.data.species(),
      ]);
      this.comp.set(comp);
      this.members.set(members);
      this.species.set(species);
      await this.reload();
      this.loadDrafts();
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  private async reload() {
    const parts = await this.data.participants(this.id());
    this.participants.set(parts);
    this.catches.set(await this.data.catches(parts.map((p) => p.id)));
    if (this.tab() === 'results') await this.loadResults();
  }

  async loadResults() {
    const [results, draw] = await Promise.all([
      this.data.competitionResults(this.id()),
      this.data.drawResults(this.id()),
    ]);
    this.results.set(results);
    this.drawResults.set(draw);
  }

  // --- draw ---
  drawSpeciesName = computed(() => {
    const id = this.comp()?.draw_species_id;
    return id ? (this.speciesById().get(id)?.name ?? null) : null;
  });

  async setDraw(type: DrawType | null, speciesId: string | null) {
    try {
      await this.data.saveCompetition({ id: this.id(), draw_type: type, draw_species_id: type ? speciesId : null });
      this.comp.update((c) => (c ? { ...c, draw_type: type, draw_species_id: type ? speciesId : null } : c));
      if (this.tab() === 'results') this.loadResults();
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  /** Is this species column the one the draw is about? */
  isDrawSpecies(speciesId: string) {
    const c = this.comp();
    return !!c?.draw_type && c.draw_species_id === speciesId;
  }

  async setTab(t: Tab) {
    if (this.tab() === 'weighin' && t !== 'weighin') await this.saveSheet();
    this.tab.set(t);
    if (t === 'results') this.loadResults();
    if (t === 'weighin') this.loadDrafts();
  }

  // --- helpers used by template ---
  nameOf(p: Participant): string {
    if (!p.member_id) return `${p.guest_name} (guest)`;
    const m = this.memberById().get(p.member_id);
    return m ? `${m.first_name} ${m.last_name}` : 'Unknown member';
  }
  speciesName(id: string) { return this.speciesById().get(id)?.name ?? '?'; }
  isPresent(memberId: string) { return this.participantByMember().has(memberId); }
  pegOf(memberId: string) { return this.participantByMember().get(memberId)?.peg_no ?? ''; }

  // --- competition ---
  /** The edit-details form (null = closed) */
  details = signal<Pick<Competition, 'name' | 'comp_date' | 'venue' | 'notes'> | null>(null);

  editDetails() {
    const c = this.comp();
    if (c) this.details.set({ name: c.name, comp_date: c.comp_date, venue: c.venue ?? '', notes: c.notes ?? '' });
  }

  async saveDetails() {
    const d = this.details();
    if (!d) return;
    if (!d.name?.trim() || !d.comp_date) { this.flash('Name and date are required'); return; }
    const patch = {
      name: d.name.trim(),
      comp_date: d.comp_date,
      venue: d.venue?.trim() || null,
      notes: d.notes?.trim() || null,
    };
    try {
      await this.data.saveCompetition({ id: this.id(), ...patch });
      this.comp.update((c) => (c ? { ...c, ...patch } : c));
      this.details.set(null);
      this.flash('Saved');
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  async setStatus(status: CompStatus) {
    await this.data.saveCompetition({ id: this.id(), status });
    this.comp.update((c) => (c ? { ...c, status } : c));
  }

  async deleteComp() {
    if (!confirm('Delete this competition and ALL its attendance and catches? This cannot be undone.')) return;
    await this.data.deleteCompetition(this.id());
    this.router.navigateByUrl('/events');
  }

  // --- attendance ---
  async toggleMember(m: Member) {
    try {
      const p = this.participantByMember().get(m.id);
      if (p) {
        const hasCatches = this.catches().some((c) => c.participant_id === p.id);
        if (hasCatches && !confirm(`${m.first_name} has catches recorded. Remove them from this comp anyway?`)) return;
        await this.data.removeParticipant(p.id);
      } else {
        await this.data.addMemberToComp(this.id(), m.id);
      }
      await this.reload();
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  async addGuest() {
    const name = this.guestName.trim();
    if (!name) return;
    try {
      await this.data.addGuestToComp(this.id(), name);
      this.guestName = '';
      await this.reload();
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  async removeGuest(p: Participant) {
    if (!confirm(`Remove guest ${p.guest_name}?`)) return;
    await this.data.removeParticipant(p.id);
    await this.reload();
  }

  async savePeg(participantId: string | undefined, peg: string) {
    if (!participantId) return;
    await this.data.setPeg(participantId, peg.trim());
    this.participants.update((ps) => ps.map((p) => (p.id === participantId ? { ...p, peg_no: peg.trim() || null } : p)));
  }

  participantIdFor(memberId: string) { return this.participantByMember().get(memberId)?.id; }

  // --- weigh sheet: one group weight per species per angler ---

  /** Fill the sheet from what's already recorded for the current angler */
  loadDrafts() {
    const a = this.currentAngler();
    this.draftsFor = a?.id ?? '';
    const factor = this.unit() === 'g' ? 1000 : 1;
    for (const sp of this.species()) {
      const lines = this.linesFor(sp.id);
      const count = lines.reduce((n, c) => n + c.fish_count, 0);
      const kg = lines.reduce((n, c) => n + Number(c.total_weight_kg), 0);
      this.drafts[sp.id] = count
        ? { count, weight: Math.round(kg * factor * 1000) / 1000 }
        : { count: null, weight: null };
    }
    const p = this.participants().find((x) => x.id === this.draftsFor);
    this.drawFish = p?.draw_fish_kg != null ? Number(p.draw_fish_kg) : null;
  }

  async pickAngler(picker: HTMLSelectElement) {
    if (!(await this.saveSheet())) { picker.value = this.draftsFor; return; }
    this.anglerId.set(picker.value);
    this.loadDrafts();
  }

  async stepAngler(dir: 1 | -1) {
    const next = this.anglers()[this.anglerIndex() + dir];
    if (!next) return;
    if (!(await this.saveSheet())) return; // stay put if something on the sheet is wrong
    this.anglerId.set(next.id);
    this.loadDrafts();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  linesFor(speciesId: string) { return this.currentLines().filter((c) => c.species_id === speciesId); }

  private draftKg(speciesId: string): number {
    const w = this.drafts[speciesId]?.weight ?? 0;
    return Math.round((this.unit() === 'g' ? w / 1000 : w) * 1000) / 1000;
  }

  pointsFor(c: Pick<Catch, 'species_id' | 'fish_count' | 'total_weight_kg'>): number {
    const s = this.speciesById().get(c.species_id);
    if (!s || !c.fish_count) return 0;
    const kg = Number(c.total_weight_kg);
    if (kg / c.fish_count < s.min_weight_kg) return 0;
    return c.fish_count * s.points_per_fish + kg * s.points_per_kg;
  }

  /** Points for one column as typed */
  draftPoints(speciesId: string): number {
    const count = this.drafts[speciesId]?.count ?? 0;
    return this.pointsFor({ species_id: speciesId, fish_count: count, total_weight_kg: this.draftKg(speciesId) });
  }

  /** Live totals for the angler's sheet as typed */
  sheetTotals() {
    let fish = 0, kg = 0, points = 0;
    for (const sp of this.species()) {
      fish += this.drafts[sp.id]?.count ?? 0;
      kg += this.draftKg(sp.id);
      points += this.draftPoints(sp.id);
    }
    return { fish, kg, points };
  }

  overLimit(s: Species): boolean {
    return !!s.max_per_angler && (this.drafts[s.id]?.count ?? 0) > s.max_per_angler;
  }

  /** Enter on the phone keypad jumps to the next box on the sheet */
  focusNext(ev: Event) {
    ev.preventDefault();
    const boxes = Array.from(document.querySelectorAll<HTMLInputElement>('.species-cols input'));
    const i = boxes.indexOf(ev.target as HTMLInputElement);
    if (i > -1 && boxes[i + 1]) boxes[i + 1].focus();
    else (ev.target as HTMLElement).blur();
  }

  /**
   * Write the sheet to the database: one line per species (insert / update / delete as needed).
   * Updates the screen straight away and saves in the background. Returns false if the sheet has a mistake.
   */
  async saveSheet(): Promise<boolean> {
    const pid = this.draftsFor;
    const angler = this.anglers().find((a) => a.id === pid);
    if (!pid || !angler) return true;

    // 1. check the sheet
    for (const sp of this.species()) {
      const count = this.drafts[sp.id]?.count ?? 0;
      const kg = this.draftKg(sp.id);
      if ((count > 0) !== (kg > 0)) {
        this.flash(`${sp.name}: fill in both number of fish and weight (or clear both)`);
        return false;
      }
      if (count < 0 || !Number.isInteger(count)) { this.flash(`${sp.name}: number of fish must be a whole number`); return false; }
      if (this.overLimit(sp)) { this.flash(`${sp.name}: limit is ${sp.max_per_angler} per angler`); return false; }
      if (count && kg / count > 25 && !confirm(`${sp.name}: ${kg} kg for ${count} fish – is that right?`)) return false;
    }

    // the biggest fish for the draw must fit inside what was weighed
    const comp = this.comp();
    const big = this.drawFish && this.drawFish > 0 ? Math.round(this.drawFish * 1000) / 1000 : null;
    if (big && comp?.draw_type === 'biggest_fish') {
      const ids = comp.draw_species_id ? [comp.draw_species_id] : this.species().map((x) => x.id);
      const pool = ids.reduce((n, id) => n + this.draftKg(id), 0);
      const fish = ids.reduce((n, id) => n + (this.drafts[id]?.count ?? 0), 0);
      const what = this.drawSpeciesName() ?? 'fish';
      if (!fish) { this.flash(`Biggest ${what}: this angler has no ${what} on the sheet`); return false; }
      if (big > pool + 0.0005) { this.flash(`Biggest ${what} (${big} kg) can't be more than the ${what} weighed (${pool} kg)`); return false; }
    }

    // 2. work out the changes
    const jobs: Promise<unknown>[] = [];
    let local = this.catches().filter((c) => c.participant_id !== pid);
    for (const sp of this.species()) {
      const count = this.drafts[sp.id]?.count ?? 0;
      const kg = this.draftKg(sp.id);
      const existing = this.catches().filter((c) => c.participant_id === pid && c.species_id === sp.id);
      const [keep, ...extra] = existing;
      const unchanged = existing.length === 1 && keep.fish_count === count && Number(keep.total_weight_kg) === kg;
      if (unchanged) { local.push(keep); continue; }

      const job = (async () => {
        for (const x of extra) await this.data.deleteCatch(x.id); // tidy any old multi-line entries first
        if (!count) { if (keep) await this.data.deleteCatch(keep.id); return; }
        if (keep) await this.data.updateCatch(keep.id, { fish_count: count, total_weight_kg: kg });
        else await this.data.addCatch({ participant_id: pid, species_id: sp.id, fish_count: count, total_weight_kg: kg, released: true });
      })();
      jobs.push(job);
      if (count) {
        local.push({
          id: keep?.id ?? `tmp-${sp.id}`, participant_id: pid, species_id: sp.id, fish_count: count,
          total_weight_kg: kg, released: true, created_at: keep?.created_at ?? new Date().toISOString(),
        });
      }
    }
    // the draw fish lives on the participant
    if (comp?.draw_type === 'biggest_fish') {
      const p = this.participants().find((x) => x.id === pid);
      const was = p?.draw_fish_kg != null ? Number(p.draw_fish_kg) : null;
      if (was !== big) {
        jobs.push(this.data.setDrawFish(pid, big));
        this.participants.update((ps) => ps.map((x) => (x.id === pid ? { ...x, draw_fish_kg: big } : x)));
      }
    }

    if (!jobs.length) return true;

    // 3. show it now, save in the background, re-sync from the DB when done
    this.catches.set(local);
    this.saving.update((n) => n + 1);
    Promise.allSettled(jobs).then(async (res) => {
      const failed = res.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
      if (failed) this.flash(`${angler.name} not fully saved: ${(failed.reason as Error).message}`);
      this.catches.set(await this.data.catches(this.participants().map((p) => p.id)));
      this.saving.update((n) => n - 1);
      if (this.tab() === 'results') this.loadResults();
    });
    return true;
  }

  flash(m: string) {
    this.toast.set(m);
    setTimeout(() => this.toast.set(''), 2500);
  }
}