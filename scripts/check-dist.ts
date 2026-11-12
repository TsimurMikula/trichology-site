// Проверяет собранный сайт (dist/browser): страницы на месте, метаданные, noindex, входящие ссылки.
// Запуск: node --import ./scripts/ts-resolve.mjs scripts/check-dist.ts (входит в npm run build).
import { existsSync, readFileSync } from 'node:fs';
import { checkDist, type BuiltPages } from '../domain/dist-check.ts';
import { DIST, collections, pages, site } from './site-content.ts';

const built: Record<string, string> = {};
for (const page of pages) {
  const file = `${DIST}${page.path === '/' ? '' : page.path}/index.html`;
  if (existsSync(file)) built[page.path] = readFileSync(file, 'utf8');
}

const errors = checkDist({
  site,
  pages,
  built: built satisfies BuiltPages,
});

for (const name of ['sitemap.xml', 'robots.txt']) {
  if (!existsSync(`${DIST}/${name}`)) errors.push(`${name}: файла нет в сборке`);
}

// Подборки без текста: страница есть, но закрыта от поиска, пока текст не написан (задача 7т)
const noText = collections.filter((c) => c.text === undefined).map((c) => c.path);
if (noText.length > 0)
  console.log(`check-dist: подборки без текста (noindex): ${noText.join(', ')}`);

// Контакты: страница показывает только заполненное; для запуска нужны телефон РБ и реквизиты ИП (Яндекс — регион)
const empty = Object.entries(site.contacts)
  .filter(([, value]) => value === '')
  .map(([key]) => key);
if (empty.length > 0)
  console.log(`check-dist: контакты не заполнены (site.json): ${empty.join(', ')}`);

if (errors.length > 0) {
  console.error(`check-dist: ${String(errors.length)} нарушений:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`check-dist: ${String(pages.length)} страниц, метаданные, noindex и ссылки в порядке`);
