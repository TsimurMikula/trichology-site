// Картинки: одни и те же размеры для scripts/images.ts (готовит файлы) и страниц (srcset).
export const IMAGE_FORMATS = ['avif', 'webp', 'jpg'] as const;
const IMAGE_DIR = '/img';

export type ImageFormat = (typeof IMAGE_FORMATS)[number];
export type ImageShape = 'product' | 'portrait';

/** Форма кадра: размеры исходного вида, ширины файлов и подсказка браузеру, сколько места займёт кадр. */
export const IMAGE_SHAPES = {
  /** Товар — квадрат: так снимают поставщики, 2 колонки на телефоне (N59). */
  product: {
    width: 1200,
    height: 1200,
    widths: [480, 800, 1200],
    sizes: '(min-width: 640px) 640px, 100vw',
  },
  /** Фото первого экрана — 4:5: на телефоне почти во всю ширину, на компьютере колонка ≈ 480 px. */
  portrait: {
    width: 960,
    height: 1200,
    widths: [480, 720, 960],
    sizes: '(min-width: 900px) 480px, calc(100vw - 2.5rem)',
  },
} as const satisfies Record<
  ImageShape,
  { width: number; height: number; widths: readonly number[]; sizes: string }
>;

export const imageUrl = (src: string, width: number, format: ImageFormat): string =>
  `${IMAGE_DIR}/${src}-${String(width)}.${format}`;

export const imageSrcset = (
  src: string,
  format: ImageFormat,
  shape: ImageShape = 'product',
): string =>
  IMAGE_SHAPES[shape].widths.map((w) => `${imageUrl(src, w, format)} ${String(w)}w`).join(', ');

export const imageSizes = (shape: ImageShape): string => IMAGE_SHAPES[shape].sizes;

export interface ImageJob {
  src: string;
  shape: ImageShape;
}

/** Что готовить: фото товаров (3:2) и фото первого экрана (4:5). Файл в двух формах сразу — ошибка. */
export const imageJobs = (input: {
  productSrcs: readonly string[];
  portraitSrcs: readonly string[];
}): ImageJob[] => {
  const jobs = new Map<string, ImageShape>();
  const add = (srcs: readonly string[], shape: ImageShape) => {
    for (const src of srcs) {
      const known = jobs.get(src);
      if (known !== undefined && known !== shape) {
        throw new Error(
          `Картинка ${src} нужна в двух формах (${known} и ${shape}) — разведите файлы`,
        );
      }
      jobs.set(src, shape);
    }
  };
  add(input.productSrcs, 'product');
  add(input.portraitSrcs, 'portrait');
  return [...jobs].map(([src, shape]) => ({ src, shape }));
};

/** Угол «белый», если яркость не ниже порога (JPEG даёт 250–254 на белом фоне). */
const WHITE_CORNER = 245;

/**
 * Как сделать квадрат из фото поставщика. Белый фон по углам (снимок упаковки на белом) — обрезать
 * поля и вписать с белыми полями: высокий флакон не режется. Иначе (студийный фон) — кадрировать.
 * `corners` — яркость верхних углов, 0–255 (низ снимка часто в тени упаковки).
 */
export const squareFit = (corners: readonly number[]): 'contain' | 'cover' =>
  corners.every((c) => c >= WHITE_CORNER) ? 'contain' : 'cover';
