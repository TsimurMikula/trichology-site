import { inject } from '@angular/core';
import type { CanMatchFn, ResolveFn, Routes } from '@angular/router';
import { Content } from './core/content';

const siteName: ResolveFn<string> = () => inject(Content).site.name;
const notFoundTitle: ResolveFn<string> = () => `Страница не найдена — ${inject(Content).site.name}`;
const loadNotFound = () => import('./pages/not-found/not-found').then((m) => m.NotFound);

/** Адрес /tovar/<slug> существует, только если такой товар есть в данных; иначе — 404. */
const productExists: CanMatchFn = async (_route, segments) => {
  const slug = segments[1]?.path;
  const { products } = await import('./core/products-data');
  return slug !== undefined && products.some((p) => p.slug === slug);
};

export const routes: Routes = [
  {
    path: '',
    title: siteName,
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'tovar/:slug',
    canMatch: [productExists],
    loadComponent: () => import('./pages/product/product').then((m) => m.Product),
  },
  {
    path: 'zakaz',
    loadComponent: () => import('./pages/order/order').then((m) => m.Order),
  },
  {
    path: 'spasibo',
    loadComponent: () => import('./pages/thanks/thanks').then((m) => m.Thanks),
  },
  { path: '404', title: notFoundTitle, loadComponent: loadNotFound },
  { path: '**', title: notFoundTitle, loadComponent: loadNotFound },
];
