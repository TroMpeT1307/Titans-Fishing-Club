import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { CATEGORIES, SeasonRow } from '../../core/models';

@Component({
  selector: 'app-leaderboard',
  imports: [FormsModule, DecimalPipe],
  templateUrl: './leaderboard.component.html',
})
export class LeaderboardComponent implements OnInit {
  private data = inject(DataService);
  categories = CATEGORIES;
  thisYear = new Date().getFullYear();
  years = [this.thisYear, this.thisYear - 1, this.thisYear - 2, this.thisYear - 3];
  year = signal(this.thisYear);
  category = signal('');
  all = signal<SeasonRow[]>([]);
  error = signal('');

  rows = computed(() => {
    const c = this.category();
    return c ? this.all().filter((r) => r.category === c) : this.all();
  });

  ngOnInit() { this.load(); }

  async load() {
    try {
      this.error.set('');
      this.all.set(await this.data.seasonLeaderboard(this.year()));
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
