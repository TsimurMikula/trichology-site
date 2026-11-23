import { inject, Injector } from '@angular/core';
import type { CanMatchFn, ResolveFn, Routes } from '@angular/router';
import type { ProductTexts } from '../../domain/schema';
import { site } from './core/site-data';

const notFoundTitle: ResolveFn<string> = () => `Страница не найдена — ${site.name}`;
const loadNotFound = () => import('./pages/not-found/not-found').then((m) => m.NotFound);

/**
 * Модуль карточки: его Angular предзагружает на странице товара, поэтому проверка адреса и тексты
 * берутся из него без отдельных запросов до показа (ADR 0009).
 */
const loadProductPage = () => import('./pages/product/product');

/** Адрес /tovar/<slug> существует, только если такой товар есть в данных; иначе — 404. */
const productExists: CanMatchFn = async (_route, segments) => {
  const slug = segments[1]?.path;
  const { productBySlug } = await loadProductPage();
  return slug !== undefined && productBySlug(slug) !== undefined;
};

/** Тексты карточки — до показа: на готовой странице они уже в HTML, гидратация видит тот же текст. */
const productTexts: ResolveFn<ProductTexts> = async (route) => {
  const injector = inject(Injector);
  const page = await loadProductPage();
  return page.productTexts(injector, route.paramMap.get('slug') ?? '');
};

/** Данные адресов-страниц грузим вместе: страница из блоков проверяется после подборки, второй запрос не нужен. */
const loadPageData = () =>
  Promise.all([import('./core/pages-data'), import('./core/collections-data')]);

/** Адрес /<slug> — страница из блоков, только если она есть в `landings.json` или `pages.json`; иначе — 404. */
const pageExists: CanMatchFn = async (_route, segments) => {
  const [{ pages }] = await loadPageData();
  return pages.some((p) => p.path === `/${segments[0]?.path ?? ''}`);
};

/** Адрес /<часть> или /<часть>/<часть> — подборка, только если она есть в `collections.json`; иначе — дальше по маршрутам. */
const collectionExists: CanMatchFn = async (_route, segments) => {
  const [, { collections }] = await loadPageData();
  const path = `/${segments.map((s) => s.path).join('/')}`;
  return collections.some((c) => c.path === path);
};
const loadCollection = () => import('./pages/collection/collection').then((m) => m.CollectionPage);

export const routes: Routes = [
  {
    path: '',
    // Без title маршрута: заголовок ставит Seo главной; title маршрута сбрасывал бы его при смене фильтров (N105)
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'tovar/:slug',
    canMatch: [productExists],
    resolve: { texts: productTexts },
    // прямой import(): по нему сборка находит, что предзагрузить на странице товара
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
    path: 'otzyv',
    loadComponent: () => import('./pages/review/review').then((m) => m.ReviewPage),
  },
  {
    path: 'podbor',
    loadComponent: () => import('./pages/quiz/quiz').then((m) => m.QuizPage),
  },
  {
    // Готовая страница под первый ответ (чипы, N62): /podbor/rost — вопрос 2 сразу в HTML
    path: 'podbor/:cel',
    loadComponent: () => import('./pages/quiz/quiz').then((m) => m.QuizPage),
  },
  {
    path: 'tovary',
    loadComponent: () => import('./pages/catalog/catalog').then((m) => m.CatalogPage),
  },
  { path: '404', title: notFoundTitle, loadComponent: loadNotFound },
  // Новые страницы-код — выше этой строки (и в RESERVED_PATHS). Подборки и страницы из блоков
  // (collections.json, landings.json, pages.json) — без правки кода: сначала подборка, потом страница.
  { path: ':slug/:sub', canMatch: [collectionExists], loadComponent: loadCollection },
  { path: ':slug', canMatch: [collectionExists], loadComponent: loadCollection },
  {
    path: ':slug',
    canMatch: [pageExists],
    loadComponent: () => import('./pages/page/page').then((m) => m.Page),
  },
  { path: '**', title: notFoundTitle, loadComponent: loadNotFound },
];
