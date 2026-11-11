// Доделывает dist/browser после ng build:
// 1. 404.html — Cloudflare ищет страницу 404 именно в этом файле, Angular кладёт её в 404/index.html;
// 2. _headers — заголовки защиты для статики (в рабочем окружении Worker статику не трогает);
// 3. лимиты размера после сжатия (Brotli, как на CDN): стартовый JS, CSS, каждый ленивый кусок;
// 4. проверка: у каждого встроенного <script> хеш есть в CSP, иначе браузер его заблокирует.
import { createHash } from 'node:crypto';
import { brotliCompressSync } from 'node:zlib';
import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { INLINE_SCRIPT_HASHES, SECURITY_HEADERS } from '../worker/src/headers.ts';

const dir = 'dist/browser';
const fail = (message) => {
  console.error(`finish-dist: ${message}`);
  process.exit(1);
};

if (!existsSync(`${dir}/404/index.html`)) fail('страница 404 не собрана (маршрут /404)');
copyFileSync(`${dir}/404/index.html`, `${dir}/404.html`);

const headerLines = Object.entries(SECURITY_HEADERS).map(([name, value]) => `  ${name}: ${value}`);
writeFileSync(`${dir}/_headers`, `/*\n${headerLines.join('\n')}\n`);

const htmlFiles = (d) =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? htmlFiles(p) : p.endsWith('.html') ? [p] : [];
  });

const inlineScript = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;
for (const file of htmlFiles(dir)) {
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
const LIMITS_KB = { initialJs: 90, css: 25, lazyJs: 60 };
const kb = (file) => brotliCompressSync(readFileSync(file)).length / 1024;
const indexHtml = readFileSync(`${dir}/index.html`, 'utf8');
const initial = new Set(
  [...indexHtml.matchAll(/(?:src|href)="\/?([^"]+\.(?:js|css))"/g)].map((m) => m[1]),
);
let initialJs = 0;
for (const file of readdirSync(dir)) {
  if (file.endsWith('.js')) {
    const size = kb(join(dir, file));
    if (initial.has(file)) initialJs += size;
    else if (size > LIMITS_KB.lazyJs) {
      fail(`ленивый кусок ${file}: ${size.toFixed(1)} КБ > ${String(LIMITS_KB.lazyJs)} КБ`);
    }
  } else if (file.endsWith('.css') && kb(join(dir, file)) > LIMITS_KB.css) {
    fail(`CSS ${file} больше ${String(LIMITS_KB.css)} КБ`);
  }
}
if (initialJs > LIMITS_KB.initialJs) {
  fail(`стартовый JS ${initialJs.toFixed(1)} КБ > ${String(LIMITS_KB.initialJs)} КБ (сжатый)`);
}
console.log(
  `finish-dist: стартовый JS ${initialJs.toFixed(1)} КБ (лимит ${String(LIMITS_KB.initialJs)}), лимиты размера ок`,
);
