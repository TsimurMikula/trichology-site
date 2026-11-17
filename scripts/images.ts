// Готовит картинки: images-src/<имя>.(svg|png|jpg|webp) и images-src/products/<id товара>.* → public/img/<имя>-<ширина>.(avif|webp|jpg).
// Фото товара — квадрат: на белом фоне — обрезать поля и вписать с белыми полями, иначе — кадрировать (domain/images.ts → squareFit).
// Запуск: node scripts/images.ts (входит в npm run build). Результат не в git — собирается каждый раз.
// Форма кадра — по месту использования (domain/images.ts → imageJobs). Падает, если у фото из содержимого нет исходника.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { IMAGE_FORMATS, IMAGE_SHAPES, imageJobs, squareFit } from '../domain/images.ts';
import type { ImageFormat } from '../domain/images.ts';

const SOURCE_DIRS = ['images-src', 'images-src/products'];
const OUT_DIR = 'public/img';
const SOURCE_EXT = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp']);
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

const sources = new Map<string, string>();
for (const dir of SOURCE_DIRS) {
  for (const file of readdirSync(dir).filter((f) => SOURCE_EXT.has(extname(f)))) {
    const name = file.slice(0, -extname(file).length);
    const known = sources.get(name);
    if (known !== undefined) {
      console.error(`images: два исходника с именем ${name}: ${known} и ${join(dir, file)}`);
      process.exit(1);
    }
    sources.set(name, join(dir, file));
  }
}

const missing = jobs.filter((job) => !sources.has(job.src)).map((job) => job.src);
if (missing.length > 0) {
  console.error(`images: нет исходника в ${SOURCE_DIRS.join(', ')} для: ${missing.join(', ')}`);
  process.exit(1);
}
// Фото товаров К1 лежат заранее (65 шт.) — в сайт идут по мере заполнения products.json; список не печатаем
const unused = [...sources]
  .filter(([name, path]) => !path.includes('products') && !jobs.some((job) => job.src === name))
  .map(([name]) => name);
if (unused.length > 0) console.log(`images: не используются (пропущены): ${unused.join(', ')}`);

const WHITE = { r: 255, g: 255, b: 255, alpha: 1 };
/** Поля вокруг упаковки на белом фоне — доля большей стороны. */
const MARGIN = 0.06;

/** Яркость верхних углов (среднее по углу уменьшенной копии): белый фон или студийный. Низ не берём — там тень упаковки. */
const cornerBrightness = async (source: string): Promise<number[]> => {
  const size = 32;
  const data = await sharp(source)
    .flatten({ background: WHITE })
    .greyscale()
    .resize(size, size, { fit: 'fill' })
    .raw()
    .toBuffer();
  return [0, size - 1].map((i) => data[i] ?? 0);
};

/** Упаковка на белом без лишнего фона, с ровными полями — потом вписывается в квадрат. */
const trimmedOnWhite = async (source: string): Promise<Buffer> => {
  const trimmed = await sharp(source)
    .flatten({ background: WHITE })
    .trim({ background: '#ffffff', threshold: 12 })
    .toBuffer({ resolveWithObject: true });
  const pad = Math.round(Math.max(trimmed.info.width, trimmed.info.height) * MARGIN);
  return sharp(trimmed.data)
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: WHITE })
    .toBuffer();
};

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
  const fresh = widths.every((width) =>
    IMAGE_FORMATS.every((format) => {
      const target = join(OUT_DIR, `${src}-${String(width)}.${format}`);
      return existsSync(target) && statSync(target).mtimeMs > stale;
    }),
  );
  if (fresh) continue;
  // Товар на белом фоне — вписать целиком (высокий флакон не режем); остальное — кадрировать
  const contain =
    shape === 'product' &&
    !source.endsWith('.svg') &&
    squareFit(await cornerBrightness(source)) === 'contain';
  const input = contain ? await trimmedOnWhite(source) : source;
  for (const width of widths) {
    const height = Math.round((width * fullHeight) / fullWidth);
    for (const format of IMAGE_FORMATS) {
      const target = join(OUT_DIR, `${src}-${String(width)}.${format}`);
      const resized = contain
        ? sharp(input).resize(width, height, { fit: 'contain', background: WHITE })
        : sharp(input).resize(width, height, { fit: 'cover', position: sharp.strategy.attention });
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
