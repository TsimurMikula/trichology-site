// Доделывает dist/browser после ng build:
// 1. 404.html — копия 404/index.html (страницу 404 отдаёт Worker, worker/src/static.ts, N106);
// 2. _headers — заголовки защиты и долгий кэш JS / CSS для статики (в рабочем окружении Worker статику не трогает);
// 3. modulepreload для всех кусков, которые страница импортирует до гидратации (Angular ставит не больше 10);
// 4. лимиты размера после сжатия (Brotli, как на CDN): стартовый JS каждой страницы, CSS, каждый кусок;
// 5. проверка: у каждого встроенного <script> хеш есть в CSP, иначе браузер его заблокирует.
import { createHash } from 'node:crypto';
import { brotliCompressSync } from 'node:zlib';
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { INLINE_SCRIPT_HASHES, SECURITY_HEADERS } from '../worker/src/headers.ts';
import { startupScripts, withPreloads } from '../domain/startup-js.ts';

const dir = 'dist/browser';
const fail = (message) => {
  console.error(`finish-dist: ${message}`);
  process.exit(1);
};

if (!existsSync(`${dir}/404/index.html`)) fail('страница 404 не собрана (маршрут /404)');
copyFileSync(`${dir}/404/index.html`, `${dir}/404.html`);

const headerLines = Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`);

// Долгий кэш (N62): JS и CSS с хешем в имени не меняются — браузер не переспрашивает сервер при каждом
// полном заходе (после главной вопрос 2 подбора — 0,85 с вместо 1,24 на Fast 4G, 1,48 вместо 3,19 на Slow 4G).
// Шрифты без хеша — 30 дней; HTML и картинки — как раньше (меняются под тем же именем).
const assets = readdirSync(dir).filter((f) => /\.(js|css)$/.test(f));
const unhashed = assets.filter((f) => !/-[\w-]{8}\.(js|css)$/.test(f));
if (unhashed.length)
  fail(`JS / CSS без хеша в имени — долгий кэш их «заморозит»: ${unhashed.join(', ')}`);
const cacheRules = [
  ['/*.js', 'public, max-age=31536000, immutable'],
  ['/*.css', 'public, max-age=31536000, immutable'],
  ['/fonts/*', 'public, max-age=2592000'],
  // Список отделений Белпочты (тикет 13): без хеша, обновляется раз в 1–3 месяца — сутки кэша хватит.
  ['/data/*', 'public, max-age=86400'],
].map(([path, value]) => `${path}\n  Cache-Control: ${value}`);
writeFileSync(`${dir}/_headers`, `/*\n${headerLines.join('\n')}\n${cacheRules.join('\n')}\n`);

const htmlFiles = readdirSync(dir, { recursive: true })
  .filter((f) => f.endsWith('.html'))
  .map((f) => join(dir, f));

const inlineScript = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
for (const file of htmlFiles) {
  for (const [, attrs, body] of readFileSync(file, 'utf8').matchAll(inlineScript)) {
    if (/type="application\/(ld\+)?json"/.test(attrs)) continue; // данные (в т.ч. JSON-LD), не код
    const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
    if (!INLINE_SCRIPT_HASHES.includes(hash)) {
      fail(`в ${file} встроенный скрипт без хеша в CSP — добавьте ${hash} в worker/src/headers.ts`);
    }
  }
}

// Лимиты размера после сжатия Brotli (как на CDN). Замер задачи 02: стартовый JS ≈ 75 КБ, CSS ≈ 1 КБ;
// ленивый кусок ≤ 60 КБ (ARCHITECTURE §8а). Ограничивают сырой размер ещё и budgets в angular.json.
const LIMITS_KB = {
  /* 90 → 93 (N51) → 95 (N56): шапка и подвал в main → 97 (N57): не урезать вид ради 1–2 КБ → 99 (N60): общий блок покупки и график курса в подборе → 100 (N101): тексты 39 товаров;
     → 110 (N103, ADR 0009): замер стал честным — вся цепочка статических импортов, а не только 10 modulepreload
     из HTML (до выноса текстов карточек на деле было 105–113, после — 96–105; при 65 товарах ≈ 109) */
  initialJs: 110,
  css: 25,
  lazyJs: 60,
};
const sizes = new Map();
const kb = (file) => {
  if (!sizes.has(file)) sizes.set(file, brotliCompressSync(readFileSync(file)).length / 1024);
  return sizes.get(file);
};

for (const file of readdirSync(dir)) {
  // main-*.js — стартовый, не ленивый: с Angular 22.3 стартовые куски склеены в него; его меряет initialJs ниже
  const lazy = file.endsWith('.js') && !file.startsWith('main-');
  if (lazy && kb(join(dir, file)) > LIMITS_KB.lazyJs) {
    fail(`кусок ${file}: ${kb(join(dir, file)).toFixed(1)} КБ > ${String(LIMITS_KB.lazyJs)} КБ`);
  } else if (file.endsWith('.css') && kb(join(dir, file)) > LIMITS_KB.css) {
    fail(`CSS ${file} больше ${String(LIMITS_KB.css)} КБ`);
  }
}

// Стартовый JS — на каждой странице (N51): скрипты из её HTML и всё, что они импортируют статически (ADR 0009).
// Недостающие modulepreload дописываем — иначе браузер узнаёт о куске (например, о списке товаров) цепочкой.
const pages = [];
const walk = (folder) => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.name === 'index.html') pages.push(path);
  }
};
walk(dir);
const source = (file) => readFileSync(join(dir, file), 'utf8');
const measured = pages
  .map((page) => {
    const html = readFileSync(page, 'utf8');
    const { all, missing } = startupScripts(html, source);
    if (missing.length > 0) writeFileSync(page, withPreloads(html, missing));
    return {
      page: `/${relative(dir, dirname(page)).replaceAll('\\', '/')}`,
      size: all.reduce((sum, file) => sum + kb(join(dir, file)), 0),
    };
  })
  .sort((x, y) => y.size - x.size);
copyFileSync(`${dir}/404/index.html`, `${dir}/404.html`); // с дописанными modulepreload
const over = measured.filter((m) => m.size > LIMITS_KB.initialJs);
if (over.length > 0) {
  fail(
    `стартовый JS > ${String(LIMITS_KB.initialJs)} КБ (сжатый): ` +
      over.map((m) => `${m.page} ${m.size.toFixed(1)}`).join(', '),
  );
}
const home = measured.find((m) => m.page === '/');
console.log(
  `finish-dist: стартовый JS — главная ${home?.size.toFixed(1) ?? '?'} КБ, больше всех ${measured[0]?.page ?? '?'} ${measured[0]?.size.toFixed(1) ?? '?'} КБ (лимит ${String(LIMITS_KB.initialJs)} на каждой из ${String(measured.length)} страниц), лимиты размера ок`,
);
