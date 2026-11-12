// Какие страницы есть на сайте и какие из них идут в поиск: общий список для sitemap.xml и check-dist.
import { collectionView } from './collection';
import { LINK_PARAMS } from './entry';
import { absoluteUrl } from './jsonld';
import type { Collection, Landing, Product, Site } from './schema';

export type PageKind = 'home' | 'catalog' | 'quiz' | 'product' | 'collection' | 'landing' | 'info';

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
  landings: readonly Landing[];
  /** Служебные страницы (доставка, возврат, политика, контакты). */
  infoPaths?: readonly string[];
}

export const sitePages = ({
  products,
  collections,
  landings,
  infoPaths = [],
}: Pages): SitePage[] => [
  { path: '/', kind: 'home', indexable: true },
  { path: '/tovary', kind: 'catalog', indexable: true },
  ...infoPaths.map((path) => ({ path, kind: 'info' as const, indexable: true })),
  { path: '/podbor', kind: 'quiz', indexable: true },
  ...collections.map((c) => ({
    path: c.path,
    kind: 'collection' as const,
    indexable: !collectionView(c, products, collections).noindex,
  })),
  ...landings.map((l) => ({ path: l.path, kind: 'landing' as const, indexable: true })),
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

export const robotsTxt = (site: Pick<Site, 'domain'>): string =>
  [
    'User-agent: *',
    'Disallow: /api/',
    `Clean-param: ${LINK_PARAMS.join('&')} /`,
    `Sitemap: ${absoluteUrl(site, '/sitemap.xml')}`,
    '',
  ].join('\n');
