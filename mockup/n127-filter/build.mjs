// ПРОТОТИП N127 — выбор вида фильтра каталога. Не код сайта: после выбора переносится в ui/product-browser.
// Данные — настоящие: товары сетки и группы «Рекомендуем» считает тот же domain/, что и сайт.
// Запуск: node --import ./scripts/ts-resolve.mjs mockup/n127-filter/build.mjs → mockup/n127-filter/data.js
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogGroups } from '../../domain/collection.ts';

const here = dirname(fileURLToPath(import.meta.url));
const read = (file) => JSON.parse(readFileSync(join(here, '../../content', file), 'utf8'));

const products = read('products.json');
const facets = read('facets.json');
const collections = read('collections.json');
const site = read('site.json');

const groups = catalogGroups(site.catalog.groups, collections, products).map((g) => ({
  title: g.title,
  ids: g.products.map((p) => p.id),
}));
const inGrid = new Set(groups.flatMap((g) => g.ids));

const data = {
  facets,
  groups,
  // Блок «Рекомендуем» главной (?page=home) — те же товары, что на сайте
  featured: site.featured.productIds.filter((id) => inGrid.has(id)),
  products: products
    .filter((p) => inGrid.has(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      tag: p.tag,
      price: p.price,
      unit: p.unitNames?.[0] ?? 'шт.',
      type: p.type,
      concerns: p.concerns ?? [],
      img: p.images?.[0]?.src ?? null,
      alt: p.images?.[0]?.alt ?? p.name,
    })),
};

writeFileSync(
  join(here, 'data.js'),
  `// Создан build.mjs из content/*.json — не править руками\nwindow.DATA = ${JSON.stringify(data)};\n`,
);
console.log(`data.js: ${String(data.products.length)} товаров, ${String(groups.length)} групп`);
