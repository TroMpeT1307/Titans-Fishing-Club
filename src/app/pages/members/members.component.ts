import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { CATEGORIES, Member } from '../../core/models';

const blank = (): Partial<Member> => ({ first_name: '', last_name: '', category: 'Senior', active: true });

@Component({
  selector: 'app-members',
  imports: [FormsModule],
  templateUrl: './members.component.html',
})
export class MembersComponent implements OnInit {
  private data = inject(DataService);
  categories = CATEGORIES;
  members = signal<Member[]>([]);
  editing = signal<Partial<Member> | null>(null);
  search = signal('');
  showInactive = signal(false);
  error = signal('');

  filtered = computed(() => {
    const s = this.search().toLowerCase();
    return this.members().filter((m) =>
      `${m.first_name} ${m.last_name} ${m.membership_no ?? ''}`.toLowerCase().includes(s));
  });

  ngOnInit() { this.load(); }

  async load() { this.members.set(await this.data.members(this.showInactive())); }

  edit(m: Member | null) {
    this.error.set('');
    this.editing.set(m ? { ...m } : blank());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async save() {
    try {
      await this.data.saveMember(this.editing()!);
      this.editing.set(null);
      await this.load();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
