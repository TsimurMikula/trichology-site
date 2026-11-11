// Готовит картинки: images-src/<имя>.(svg|png|jpg) → public/img/<имя>-<ширина>.(avif|webp|jpg).
// Запуск: node scripts/images.ts (входит в npm run build). Результат не в git — собирается каждый раз.
// Падает, если у товара из content/products.json нет исходника.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { IMAGE_FORMATS, IMAGE_SIZE, IMAGE_WIDTHS } from '../domain/images.ts';
import type { ImageFormat } from '../domain/images.ts';

const SOURCE_DIR = 'images-src';
const OUT_DIR = 'public/img';
const SOURCE_EXT = new Set(['.svg', '.png', '.jpg', '.jpeg']);

const products = JSON.parse(readFileSync('content/products.json', 'utf8')) as {
  images: { src: string }[];
}[];

const sources = new Map(
  readdirSync(SOURCE_DIR)
    .filter((file) => SOURCE_EXT.has(extname(file)))
    .map((file) => [file.slice(0, -extname(file).length), join(SOURCE_DIR, file)]),
);

const missing = [...new Set(products.flatMap((p) => p.images.map((i) => i.src)))].filter(
  (src) => !sources.has(src),
);
if (missing.length > 0) {
  console.error(`images: нет исходника в ${SOURCE_DIR}/ для: ${missing.join(', ')}`);
  process.exit(1);
}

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
for (const [name, source] of sources) {
  for (const width of IMAGE_WIDTHS) {
    const height = Math.round((width * IMAGE_SIZE.height) / IMAGE_SIZE.width);
    for (const format of IMAGE_FORMATS) {
      const target = join(OUT_DIR, `${name}-${String(width)}.${format}`);
      if (existsSync(target) && statSync(target).mtimeMs > statSync(source).mtimeMs) continue;
      const resized = sharp(source).resize(width, height, { fit: 'cover' });
      await encode(resized, format).toFile(target);
      made++;
    }
  }
}
console.log(`images: готово, новых файлов ${String(made)}`);
