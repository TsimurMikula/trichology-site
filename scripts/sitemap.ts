// Пишет dist/browser/sitemap.xml (только индексируемые страницы, дата — сегодня) и robots.txt.
// Запуск: node --import ./scripts/ts-resolve.mjs scripts/sitemap.ts (входит в npm run build).
import { writeFileSync } from 'node:fs';
import { robotsTxt, sitemapXml } from '../domain/sitemap.ts';
import { DIST, pages, site } from './site-content.ts';

const today = new Date().toISOString().slice(0, 10);
writeFileSync(`${DIST}/sitemap.xml`, sitemapXml(site, pages, today));
writeFileSync(`${DIST}/robots.txt`, robotsTxt(site));
console.log(`sitemap: ${String(pages.filter((p) => p.indexable).length)} страниц в индексе`);
