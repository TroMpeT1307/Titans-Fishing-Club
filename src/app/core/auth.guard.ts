import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SupabaseService } from './supabase.service';

export const authGuard: CanActivateFn = async (_route, state) => {
  const sb = inject(SupabaseService);
  const router = inject(Router);
  return (await sb.isLoggedIn())
    ? true
    : router.createUrlTree(['/login'], { queryParams: { next: state.url } });
};
