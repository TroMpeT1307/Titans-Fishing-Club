import { Component, computed, input } from '@angular/core';
import { Competition, DrawResult, drawLabel } from '../core/models';

/** "🎯 Draw: Biggest Mudfish" card with the winner and runners-up. Used on the public and manage pages. */
@Component({
  selector: 'app-draw-results',
  templateUrl: './draw-results.component.html',
})
export class DrawResultsComponent {
  comp = input<Competition | null>(null);
  speciesName = input<string | null>(null);
  results = input<DrawResult[]>([]);
  /** How many places to list */
  limit = input(3);

  label = computed(() => drawLabel(this.comp()?.draw_type ?? null, this.speciesName()));

  value(r: DrawResult): string {
    if (this.comp()?.draw_type === 'most_fish') {
      return `${r.draw_value} fish · ${Number(r.draw_weight_kg).toFixed(3)} kg`;
    }
    return `${Number(r.draw_value).toFixed(3)} kg`;
  }

  /** Joint winners share the trophy */
  isTie(i: number): boolean {
    const [top] = this.results();
    const r = this.results()[i];
    return Number(r.draw_value) === Number(top.draw_value) && Number(r.draw_weight_kg) === Number(top.draw_weight_kg);
  }
}
