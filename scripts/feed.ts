// Пишет dist/browser/feed.yml — YML для товарных кампаний Директа (адрес: <домен>/feed.yml).
// Запуск: node --import ./scripts/ts-resolve.mjs scripts/feed.ts (входит в npm run build).
import { readFileSync, writeFileSync } from 'node:fs';
import { feedYml } from '../domain/feed.ts';
import type { Product } from '../domain/schema.ts';
import { DIST, site } from './site-content.ts';

const products = JSON.parse(readFileSync('content/products.json', 'utf8')) as Product[];
writeFileSync(`${DIST}/feed.yml`, feedYml(site, products, new Date()));
console.log(`feed: ${String(products.filter((p) => p.visible).length)} товаров`);
