import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { SupabaseService } from '../../core/supabase.service';
import { Competition, drawLabel } from '../../core/models';

/** Public list of events. Logged-in committee members also get "+ New competition". */
@Component({
  selector: 'app-competitions',
  imports: [FormsModule, RouterLink, DatePipe, NgTemplateOutlet],
  templateUrl: './competitions.component.html',
})
export class CompetitionsComponent implements OnInit {
  private data = inject(DataService);
  private sb = inject(SupabaseService);
  private router = inject(Router);

  loggedIn = computed(() => !!this.sb.session());
  today = new Date().toLocaleDateString('en-CA'); // yyyy-mm-dd, local time
  thisYear = new Date().getFullYear();
  years = [this.thisYear, this.thisYear - 1, this.thisYear - 2, this.thisYear - 3];
  year = signal(this.thisYear);

  upcoming = signal<Competition[]>([]);
  seasonComps = signal<Competition[]>([]);
  /** Fished events: date passed, or already started / completed */
  past = computed(() => this.seasonComps().filter((c) => c.comp_date < this.today || c.status !== 'Planned'));

  creating = signal(false);
  error = signal('');
  draft: Partial<Competition> = { name: '', venue: '', comp_date: this.today };

  async ngOnInit() {
    try {
      for (const sp of await this.data.species(true)) this.speciesNames.set(sp.id, sp.name);
      const all = await this.data.upcomingCompetitions(this.today);
      this.upcoming.set(all.filter((c) => c.status === 'Planned'));
    } catch (e) {
      this.error.set((e as Error).message);
    }
    this.load();
  }

  async load() { this.seasonComps.set(await this.data.competitions(this.year())); }

  private speciesNames = new Map<string, string>();
  drawText(c: Competition) {
    return drawLabel(c.draw_type, c.draw_species_id ? this.speciesNames.get(c.draw_species_id) : null);
  }

  label(c: Competition) {
    if (c.status === 'In progress') return 'Live';
    if (c.status === 'Completed') return 'Results';
    return c.comp_date >= this.today ? 'Upcoming' : 'Planned';
  }

  async create() {
    try {
      const id = await this.data.saveCompetition({ ...this.draft, status: 'Planned' });
      this.router.navigate(['/competitions', id]);
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
