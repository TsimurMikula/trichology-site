import { describe, expect, it } from 'vitest';
import { robotsTxt, sitemapXml, sitePages } from './sitemap';
import type { Collection, Landing, Product } from './schema';

const product = (id: string, visible = true) => ({ id, slug: `${id}-slug`, visible }) as Product;
const collection = (path: string, section: string, text?: string) =>
  ({ path, filter: { section: [section] }, text }) as Collection;
const landing = (path: string) => ({ path }) as Landing;

const content = {
  products: [
    { ...product('a'), section: 'one', type: 'lotion' },
    { ...product('b'), section: 'one', type: 'serum' },
    { ...product('hidden', false), section: 'two', type: 'lotion' },
  ] as Product[],
  collections: [
    collection('/one', 'one', 'Текст'), // 2 товара и текст
    collection('/one/draft', 'one'), // без текста
    collection('/two', 'two', 'Текст'), // нет видимых товаров
  ],
  landings: [landing('/ad')],
};

const byPath = (path: string) => sitePages(content).find((p) => p.path === path);

describe('sitePages', () => {
  it('перечисляет главную, каталог, подбор, подборки, витрины и все товары — включая скрытые', () => {
    expect(sitePages(content).map((p) => [p.path, p.kind])).toEqual([
      ['/', 'home'],
      ['/tovary', 'catalog'],
      ['/podbor', 'quiz'],
      ['/one', 'collection'],
      ['/one/draft', 'collection'],
      ['/two', 'collection'],
      ['/ad', 'landing'],
      ['/tovar/a-slug', 'product'],
      ['/tovar/b-slug', 'product'],
      ['/tovar/hidden-slug', 'product'],
    ]);
  });

  it('в индексе: подборка с ≥ 2 товарами и текстом, видимые товары, витрины, главная, каталог', () => {
    for (const path of ['/', '/tovary', '/podbor', '/one', '/ad', '/tovar/a-slug']) {
      expect(byPath(path)?.indexable, path).toBe(true);
    }
  });

  it('закрыты: подборка без текста или без товаров и скрытый товар', () => {
    for (const path of ['/one/draft', '/two', '/tovar/hidden-slug']) {
      expect(byPath(path)?.indexable, path).toBe(false);
    }
  });
});

describe('sitemapXml', () => {
  const xml = sitemapXml({ domain: 'https://example.by' }, sitePages(content), '2026-11-12');

  it('содержит только индексируемые страницы с абсолютным адресом и датой', () => {
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual([
      'https://example.by',
      'https://example.by/tovary',
      'https://example.by/podbor',
      'https://example.by/one',
      'https://example.by/ad',
      'https://example.by/tovar/a-slug',
      'https://example.by/tovar/b-slug',
    ]);
    expect(xml.match(/<lastmod>2026-11-12<\/lastmod>/g)).toHaveLength(7);
  });

  it('XML корректен: заголовок, пространство имён, без закрытых страниц', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).not.toContain('hidden');
    expect(xml).not.toContain('draft');
  });
});

describe('robotsTxt', () => {
  const robots = robotsTxt({ domain: 'https://example.by' });

  it('ссылается на карту сайта и закрывает API', () => {
    expect(robots).toContain('Sitemap: https://example.by/sitemap.xml');
    expect(robots).toContain('Disallow: /api/');
  });

  it('Clean-param убирает параметры рекламы и фасовки (Яндекс)', () => {
    const line = robots.split('\n').find((l) => l.startsWith('Clean-param:')) ?? '';
    for (const param of ['kol', 'promo', 'cel', 'utm_source', 'fbclid', 'yclid']) {
      expect(line, param).toContain(param);
    }
    expect(line.endsWith(' /')).toBe(true);
  });
});

describe('sitePages: служебные страницы', () => {
  it('служебные страницы идут в поиск и добавляются после каталога', () => {
    const pages = sitePages({ ...content, infoPaths: ['/dostavka-oplata', '/kontakty'] });
    expect(pages.filter((p) => p.kind === 'info').map((p) => [p.path, p.indexable])).toEqual([
      ['/dostavka-oplata', true],
      ['/kontakty', true],
    ]);
    expect(pages.slice(0, 4).map((p) => p.path)).toContain('/kontakty');
  });
});
