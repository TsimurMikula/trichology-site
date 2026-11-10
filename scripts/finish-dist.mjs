// Доделывает dist/browser после ng build:
// 1. 404.html — Cloudflare ищет страницу 404 именно в этом файле, Angular кладёт её в 404/index.html;
// 2. _headers — заголовки защиты для статики (в рабочем окружении Worker статику не трогает);
// 3. проверка: у каждого встроенного <script> хеш есть в CSP, иначе браузер его заблокирует.
import { createHash } from 'node:crypto';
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
    if (/type="application\/json"/.test(attrs)) continue; // данные, не код
    const hash = `'sha256-${createHash('sha256').update(body).digest('base64')}'`;
    if (!INLINE_SCRIPT_HASHES.includes(hash)) {
      fail(`в ${file} встроенный скрипт без хеша в CSP — добавьте ${hash} в worker/src/headers.ts`);
    }
  }
}
