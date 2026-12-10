import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { Species } from '../../core/models';

@Component({
  selector: 'app-species',
  imports: [FormsModule],
  templateUrl: './species.component.html',
})
export class SpeciesComponent implements OnInit {
  private data = inject(DataService);
  rows = signal<Partial<Species>[]>([]);
  msg = signal('');

  async ngOnInit() { this.rows.set(await this.data.species(true)); }

  add() {
    this.rows.update((r) => [{ name: '', points_per_fish: 10, points_per_kg: 10, min_weight_kg: 0, max_per_angler: null, active: true }, ...r]);
  }

  async save(s: Partial<Species>) {
    try {
      await this.data.saveSpecies(s);
      this.rows.set(await this.data.species(true));
      this.flash('Saved');
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  async remove(s: Partial<Species>, index: number) {
    // A new row that was never saved: just drop it from the screen
    if (!s.id) {
      this.rows.update((r) => r.filter((_, i) => i !== index));
      return;
    }
    try {
      const used = await this.data.speciesCatchCount(s.id);
      if (used > 0) {
        // Deleting would wipe those catches from past results, so offer to hide it instead
        if (!s.active) {
          this.flash(`${s.name} has ${used} catch line(s) recorded, so it can't be deleted. It's already hidden.`);
          return;
        }
        if (!confirm(`${s.name} has ${used} catch line(s) recorded in competitions, so it can't be deleted ` +
                     `without changing past scores.\n\nHide it instead? It won't show at weigh-in any more.`)) return;
        await this.data.saveSpecies({ id: s.id, active: false });
        this.rows.set(await this.data.species(true));
        this.flash(`${s.name} hidden`);
        return;
      }
      if (!confirm(`Remove ${s.name}? This cannot be undone.`)) return;
      await this.data.deleteSpecies(s.id);
      this.rows.set(await this.data.species(true));
      this.flash(`${s.name} removed`);
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  private flash(m: string) {
    this.msg.set(m);
    setTimeout(() => this.msg.set(''), 2500);
  }
}
