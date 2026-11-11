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
  // Главная — заглушка до задачи 08; на витрины под рекламу ссылки появятся с главной (08)
  metaExempt: ['/'],
  orphanExempt: pages.filter((p) => p.kind === 'landing').map((p) => p.path),
});

for (const name of ['sitemap.xml', 'robots.txt']) {
  if (!existsSync(`${DIST}/${name}`)) errors.push(`${name}: файла нет в сборке`);
}

// Подборки без текста: страница есть, но закрыта от поиска, пока текст не написан (задача 7т)
const noText = collections.filter((c) => c.text === undefined).map((c) => c.path);
if (noText.length > 0)
  console.log(`check-dist: подборки без текста (noindex): ${noText.join(', ')}`);

if (errors.length > 0) {
  console.error(`check-dist: ${String(errors.length)} нарушений:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`check-dist: ${String(pages.length)} страниц, метаданные, noindex и ссылки в порядке`);
