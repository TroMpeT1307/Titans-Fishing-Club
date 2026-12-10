import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'leaderboard' },
  {
    path: 'leaderboard',
    loadComponent: () => import('./pages/leaderboard/leaderboard.component').then((m) => m.LeaderboardComponent),
  },
  {
    path: 'records',
    loadComponent: () => import('./pages/records/records.component').then((m) => m.RecordsComponent),
  },
  {
    path: 'committee',
    loadComponent: () => import('./pages/committee/committee.component').then((m) => m.CommitteeComponent),
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'members',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/members/members.component').then((m) => m.MembersComponent),
  },
  {
    path: 'events',
    loadComponent: () => import('./pages/competitions/competitions.component').then((m) => m.CompetitionsComponent),
  },
  {
    path: 'events/:id',
    loadComponent: () => import('./pages/event/event.component').then((m) => m.EventComponent),
  },
  { path: 'competitions', pathMatch: 'full', redirectTo: 'events' },
  {
    path: 'competitions/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/competition-day/competition-day.component').then((m) => m.CompetitionDayComponent),
  },
  {
    path: 'species',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/species/species.component').then((m) => m.SpeciesComponent),
  },
  { path: '**', redirectTo: 'leaderboard' },
];
