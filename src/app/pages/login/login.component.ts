import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SupabaseService } from '../../core/supabase.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private sb = inject(SupabaseService);
  private router = inject(Router);
  next = input<string>();

  email = '';
  password = '';
  busy = signal(false);
  error = signal('');

  async submit() {
    this.busy.set(true);
    this.error.set('');
    const { error } = await this.sb.signIn(this.email, this.password);
    this.busy.set(false);
    if (error) this.error.set(error.message);
    else this.router.navigateByUrl(this.next() || '/events');
  }
}
