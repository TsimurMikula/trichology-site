// Готовит картинки: images-src/<имя>.(svg|png|jpg) → public/img/<имя>-<ширина>.(avif|webp|jpg).
// Запуск: node scripts/images.ts (входит в npm run build). Результат не в git — собирается каждый раз.
// Форма кадра — по месту использования (domain/images.ts → imageJobs). Падает, если у фото из содержимого нет исходника.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { IMAGE_FORMATS, IMAGE_SHAPES, imageJobs } from '../domain/images.ts';
import type { ImageFormat } from '../domain/images.ts';

const SOURCE_DIR = 'images-src';
const OUT_DIR = 'public/img';
const SOURCE_EXT = new Set(['.svg', '.png', '.jpg', '.jpeg']);
// Размеры и формы живут в domain/images.ts: поменялись они или этот скрипт — файлы готовим заново.
const CODE_FILES = ['domain/images.ts', 'scripts/images.ts'];

const readJson = (name: string): unknown =>
  JSON.parse(readFileSync(`content/${name}.json`, 'utf8'));

const products = readJson('products') as { images: { src: string }[] }[];

// Фото первого экрана (4:5) — блок intro с полем photo.src на главной и страницах (блок появится в задаче 15, п. 6).
const introPhotos = (blocks: unknown): string[] =>
  Array.isArray(blocks)
    ? blocks.flatMap((block: { type?: string; photo?: { src?: string } }) =>
        block.type === 'intro' && block.photo?.src ? [block.photo.src] : [],
      )
    : [];
const home = readJson('home') as { blocks?: unknown };
const pages = [
  ...(readJson('landings') as { blocks?: unknown }[]),
  ...(readJson('pages') as { blocks?: unknown }[]),
];

const jobs = imageJobs({
  productSrcs: products.flatMap((p) => p.images.map((i) => i.src)),
  portraitSrcs: [home, ...pages].flatMap((page) => introPhotos(page.blocks)),
});

const sources = new Map(
  readdirSync(SOURCE_DIR)
    .filter((file) => SOURCE_EXT.has(extname(file)))
    .map((file) => [file.slice(0, -extname(file).length), join(SOURCE_DIR, file)]),
);

const missing = jobs.filter((job) => !sources.has(job.src)).map((job) => job.src);
if (missing.length > 0) {
  console.error(`images: нет исходника в ${SOURCE_DIR}/ для: ${missing.join(', ')}`);
  process.exit(1);
}
const unused = [...sources.keys()].filter((name) => !jobs.some((job) => job.src === name));
if (unused.length > 0) console.log(`images: не используются (пропущены): ${unused.join(', ')}`);

const codeTime = Math.max(...CODE_FILES.map((file) => statSync(file).mtimeMs));
// Предупреждение: фото первого экрана тяжелее порога замедляет LCP (7r-15-tech.md)
const MAX_PORTRAIT_KB = 90;

mkdirSync(OUT_DIR, { recursive: true });

const encode = (image: ReturnType<typeof sharp>, format: ImageFormat) => {
  switch (format) {
    case 'avif':
      return image.avif({ quality: 50, effort: 4 });
    case 'webp':
      return image.webp({ quality: 75 });
    case 'jpg':
      return image.jpeg({ quality: 78, mozjpeg: true });
  }
};

let made = 0;
for (const { src, shape } of jobs) {
  const source = sources.get(src);
  if (source === undefined) continue; // уже проверено выше
  const { widths, width: fullWidth, height: fullHeight } = IMAGE_SHAPES[shape];
  const stale = Math.max(statSync(source).mtimeMs, codeTime);
  for (const width of widths) {
    const height = Math.round((width * fullHeight) / fullWidth);
    for (const format of IMAGE_FORMATS) {
      const target = join(OUT_DIR, `${src}-${String(width)}.${format}`);
      if (existsSync(target) && statSync(target).mtimeMs > stale) continue;
      const resized = sharp(source).resize(width, height, {
        fit: 'cover',
        position: sharp.strategy.attention,
      });
      await encode(resized, format).toFile(target);
      made++;
    }
  }
  if (shape === 'portrait') {
    const middle = join(OUT_DIR, `${src}-${String(widths[1])}.avif`);
    const kb = Math.round(statSync(middle).size / 1024);
    if (kb > MAX_PORTRAIT_KB)
      console.warn(`images: ${middle} — ${String(kb)} КБ (> ${String(MAX_PORTRAIT_KB)})`);
  }
}
console.log(`images: готово, новых файлов ${String(made)}`);
