// Данные сайта для скриптов сборки: те же файлы content/*.json, что читает сайт.
import { readFileSync } from 'node:fs';
import { sitePages } from '../domain/sitemap.ts';
import type { Collection, InfoPage, Landing, Product, Site } from '../domain/schema.ts';

const read = (name: string): unknown => JSON.parse(readFileSync(`content/${name}.json`, 'utf8'));

export const site = read('site') as Site;
export const collections = read('collections') as Collection[];
export const pages = sitePages({
  products: read('products') as Product[],
  collections,
  landings: read('landings') as Landing[],
  infoPaths: (read('pages') as InfoPage[]).map((p) => p.path),
});
export const DIST = 'dist/browser';
