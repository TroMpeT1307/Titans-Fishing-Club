import { Component, computed, inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SupabaseService } from './core/supabase.service';
import { environment } from '../environments/environment';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet],
  templateUrl: './app.component.html',
})
export class AppComponent {
  private sb = inject(SupabaseService);
  private router = inject(Router);
  clubName = environment.clubName;
  loggedIn = computed(() => !!this.sb.session());

  async logout() {
    await this.sb.signOut();
    this.router.navigateByUrl('/leaderboard');
  }
}
