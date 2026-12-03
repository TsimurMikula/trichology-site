// Какие страницы есть на сайте и какие из них идут в поиск: общий список для sitemap.xml и check-dist.
import { collectionView } from './collection';
import { LINK_PARAMS } from './entry';
import { absoluteUrl } from './jsonld';
import type { Collection, Page, Product, Site } from './schema';

export type PageKind = 'home' | 'catalog' | 'quiz' | 'product' | 'collection' | 'page';

export interface SitePage {
  /** Адрес от корня: «/», «/tovar/x». */
  path: string;
  kind: PageKind;
  /** В поиск: попадает в sitemap.xml. Закрытые страницы всё равно собираются. */
  indexable: boolean;
}

interface Pages {
  products: readonly Product[];
  collections: readonly Collection[];
  /** Страницы из блоков: витрины и служебные (landings.json + pages.json). */
  pages: readonly Pick<Page, 'path' | 'noindex'>[];
}

export const sitePages = ({ products, collections, pages }: Pages): SitePage[] => [
  { path: '/', kind: 'home', indexable: true },
  { path: '/tovary', kind: 'catalog', indexable: true },
  { path: '/podbor', kind: 'quiz', indexable: true },
  ...collections.map((c) => ({
    path: c.path,
    kind: 'collection' as const,
    indexable: !collectionView(c, products, collections).noindex,
  })),
  // noindex (например, /_bloki) — собирается и проверяется check-dist, но не в sitemap
  ...pages.map((p) => ({ path: p.path, kind: 'page' as const, indexable: p.noindex !== true })),
  // Скрытые товары собираются (старые ссылки не ведут в 404), но в поиск не идут
  ...products.map((p) => ({
    path: `/tovar/${p.slug}`,
    kind: 'product' as const,
    indexable: p.visible,
  })),
];

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** sitemap.xml: только индексируемые страницы; `lastmod` — дата сборки («2026-11-12»). */
export const sitemapXml = (
  site: Pick<Site, 'domain'>,
  pages: readonly SitePage[],
  lastmod: string,
): string => {
  const urls = pages
    .filter((page) => page.indexable)
    .map(
      (page) =>
        `  <url><loc>${escapeXml(absoluteUrl(site, page.path))}</loc><lastmod>${lastmod}</lastmod></url>`,
    );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
};

/** Фильтры каталога (ключи `content/facets.json`) и порядок: сетка та же, страница одна (N127, ADR 0010). */
const CATALOG_PARAMS = ['zadacha', 'prichina', 'tip', 'brend', 'sort'];

export const robotsTxt = (site: Pick<Site, 'domain'>): string =>
  [
    'User-agent: *',
    'Disallow: /api/',
    // «/_…» — закрытые страницы (/_bloki — все блоки на одной странице)
    'Disallow: /_',
    `Clean-param: ${[...LINK_PARAMS, ...CATALOG_PARAMS].join('&')} /`,
    `Sitemap: ${absoluteUrl(site, '/sitemap.xml')}`,
    '',
  ].join('\n');
