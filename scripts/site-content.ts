// Данные сайта для скриптов сборки: те же файлы content/*.json, что читает сайт.
import { readFileSync } from 'node:fs';
import { sitePages } from '../domain/sitemap.ts';
import type { Collection, Page, Product, Site } from '../domain/schema.ts';

const read = (name: string): unknown => JSON.parse(readFileSync(`content/${name}.json`, 'utf8'));

export const site = read('site') as Site;
export const collections = read('collections') as Collection[];
export const pages = sitePages({
  products: read('products') as Product[],
  collections,
  pages: [...(read('landings') as Page[]), ...(read('pages') as Page[])],
});
export const DIST = 'dist/browser';
