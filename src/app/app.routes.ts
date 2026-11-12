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

/** Данные адресов-страниц грузим вместе: витрина проверяется после подборки, второй запрос не нужен. */
const loadPageData = () =>
  Promise.all([import('./core/landings-data'), import('./core/collections-data')]);

/** Адрес /<slug> — витрина, только если она есть в `landings.json`; иначе — 404. */
const landingExists: CanMatchFn = async (_route, segments) => {
  const [{ landings }] = await loadPageData();
  return landings.some((l) => l.path === `/${segments[0]?.path ?? ''}`);
};

/** Адрес /<часть> или /<часть>/<часть> — подборка, только если она есть в `collections.json`; иначе — дальше по маршрутам. */
const collectionExists: CanMatchFn = async (_route, segments) => {
  const [, { collections }] = await loadPageData();
  const path = `/${segments.map((s) => s.path).join('/')}`;
  return collections.some((c) => c.path === path);
};
const loadInfo = () => import('./pages/info/info').then((m) => m.Info);
const loadCollection = () => import('./pages/collection/collection').then((m) => m.CollectionPage);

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
  {
    path: 'podbor',
    loadComponent: () => import('./pages/quiz/quiz').then((m) => m.QuizPage),
  },
  {
    path: 'tovary',
    loadComponent: () => import('./pages/catalog/catalog').then((m) => m.CatalogPage),
  },
  // Служебные страницы (адреса — в RESERVED_PATHS): один компонент, адрес — в данных маршрута
  { path: 'dostavka-oplata', data: { path: '/dostavka-oplata' }, loadComponent: loadInfo },
  { path: 'vozvrat', data: { path: '/vozvrat' }, loadComponent: loadInfo },
  { path: 'politika', data: { path: '/politika' }, loadComponent: loadInfo },
  { path: 'kontakty', data: { path: '/kontakty' }, loadComponent: loadInfo },
  { path: '404', title: notFoundTitle, loadComponent: loadNotFound },
  // Новые страницы — выше этой строки. Подборки и витрины (collections.json, landings.json) — без правки кода.
  { path: ':slug/:sub', canMatch: [collectionExists], loadComponent: loadCollection },
  { path: ':slug', canMatch: [collectionExists], loadComponent: loadCollection },
  {
    path: ':slug',
    canMatch: [landingExists],
    loadComponent: () => import('./pages/landing/landing').then((m) => m.Landing),
  },
  { path: '**', title: notFoundTitle, loadComponent: loadNotFound },
];
