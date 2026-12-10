import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { SupabaseService } from '../../core/supabase.service';
import { Competition, CompetitionResult, DrawResult } from '../../core/models';
import { DrawResultsComponent } from '../../shared/draw-results.component';

/** Public, read-only view of one event and its results */
@Component({
  selector: 'app-event',
  imports: [RouterLink, DatePipe, DecimalPipe, DrawResultsComponent],
  templateUrl: './event.component.html',
})
export class EventComponent implements OnInit {
  private data = inject(DataService);
  private sb = inject(SupabaseService);

  /** Route param :id */
  id = input.required<string>();

  loggedIn = computed(() => !!this.sb.session());
  today = new Date().toLocaleDateString('en-CA');
  comp = signal<Competition | null>(null);
  results = signal<CompetitionResult[]>([]);
  draw = signal<DrawResult[]>([]);
  drawSpecies = signal<string | null>(null);
  error = signal('');

  totals = computed(() => ({
    fish: this.results().reduce((n, r) => n + r.fish_count, 0),
    kg: this.results().reduce((n, r) => n + Number(r.total_weight_kg), 0),
  }));

  async ngOnInit() {
    try {
      const [comp, results, draw] = await Promise.all([
        this.data.competition(this.id()),
        this.data.competitionResults(this.id()),
        this.data.drawResults(this.id()),
      ]);
      this.comp.set(comp);
      this.results.set(results);
      this.draw.set(draw);
      if (comp.draw_species_id) {
        const sp = (await this.data.species(true)).find((x) => x.id === comp.draw_species_id);
        this.drawSpecies.set(sp?.name ?? null);
      }
    } catch {
      this.error.set('Event not found.');
    }
  }
}
