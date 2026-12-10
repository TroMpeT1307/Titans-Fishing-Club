import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { SupabaseService } from '../../core/supabase.service';
import { COMMITTEE_ROLES, CommitteePublic, CommitteeRow, Member } from '../../core/models';

@Component({
  selector: 'app-committee',
  imports: [FormsModule],
  templateUrl: './committee.component.html',
})
export class CommitteeComponent implements OnInit {
  private data = inject(DataService);
  private sb = inject(SupabaseService);

  roles = COMMITTEE_ROLES;
  loggedIn = computed(() => !!this.sb.session());
  editing = signal(false);
  publicList = signal<CommitteePublic[]>([]);
  rows = signal<Partial<CommitteeRow>[]>([]);
  members = signal<Member[]>([]);
  msg = signal('');

  async ngOnInit() { await this.loadPublic(); }

  private async loadPublic() {
    try { this.publicList.set(await this.data.committeePublic()); }
    catch (e) { this.flash((e as Error).message); }
  }

  private async loadRows() { this.rows.set(await this.data.committeeRows()); }

  async toggleEdit() {
    if (this.editing()) {
      this.editing.set(false);
      await this.loadPublic();
      return;
    }
    try {
      const [members] = await Promise.all([this.data.members(), this.loadRows()]);
      this.members.set(members);
      this.editing.set(true);
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  add() {
    const next = Math.max(0, ...this.rows().map((r) => r.sort_order ?? 0)) + 1;
    this.rows.update((r) => [...r, { member_id: '', role: '', sort_order: next, show_phone: false, show_email: false }]);
  }

  async save(row: Partial<CommitteeRow>) {
    if (!row.member_id || !row.role?.trim()) { this.flash('Pick a member and a role'); return; }
    try {
      await this.data.saveCommittee({ ...row, role: row.role.trim() });
      await this.loadRows();
      this.flash('Saved');
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  async remove(row: Partial<CommitteeRow>, index: number) {
    if (!row.id) { this.rows.update((r) => r.filter((_, i) => i !== index)); return; }
    const m = this.members().find((x) => x.id === row.member_id);
    if (!confirm(`Remove ${m ? m.first_name + ' ' + m.last_name : 'this person'} as ${row.role}?`)) return;
    try {
      await this.data.deleteCommittee(row.id);
      await this.loadRows();
      this.flash('Removed');
    } catch (e) {
      this.flash((e as Error).message);
    }
  }

  /** Swap with the neighbour and renumber everyone so the order sticks */
  async move(index: number, dir: 1 | -1) {
    const list = [...this.rows()];
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    list.forEach((r, i) => (r.sort_order = i + 1));
    this.rows.set(list);
    try {
      await Promise.all(list.filter((r) => r.id).map((r) => this.data.saveCommittee({ id: r.id, sort_order: r.sort_order })));
    } catch (e) {
      this.flash((e as Error).message);
      await this.loadRows();
    }
  }

  private flash(m: string) {
    this.msg.set(m);
    setTimeout(() => this.msg.set(''), 2500);
  }
}
