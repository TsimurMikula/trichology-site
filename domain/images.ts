// Размеры картинок: одни и те же для scripts/images.ts (готовит файлы) и страниц (srcset).
export const IMAGE_WIDTHS = [480, 800, 1200] as const;
export const IMAGE_FORMATS = ['avif', 'webp', 'jpg'] as const;
/** Исходник и результат — 3:2. */
export const IMAGE_SIZE = { width: 1200, height: 800 } as const;
export const IMAGE_DIR = '/img';

export type ImageFormat = (typeof IMAGE_FORMATS)[number];

export const imageUrl = (src: string, width: number, format: ImageFormat): string =>
  `${IMAGE_DIR}/${src}-${String(width)}.${format}`;

export const imageSrcset = (src: string, format: ImageFormat): string =>
  IMAGE_WIDTHS.map((w) => `${imageUrl(src, w, format)} ${String(w)}w`).join(', ');
