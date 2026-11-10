import type { Routes } from '@angular/router';

const notFoundTitle = 'Страница не найдена — Густота';
const loadNotFound = () => import('./pages/not-found/not-found').then((m) => m.NotFound);

export const routes: Routes = [
  {
    path: '',
    title: 'Густота',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  { path: '404', title: notFoundTitle, loadComponent: loadNotFound },
  { path: '**', title: notFoundTitle, loadComponent: loadNotFound },
];
