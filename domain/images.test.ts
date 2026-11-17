import { describe, expect, it } from 'vitest';
import { imageJobs, imageSizes, imageSrcset, imageUrl, IMAGE_SHAPES, squareFit } from './images';

describe('imageJobs', () => {
  it('фото товаров — квадрат, фото первого экрана — 4:5', () => {
    const jobs = imageJobs({
      productSrcs: ['lotion-x', 'serum-x'],
      portraitSrcs: ['home-hero'],
    });
    expect(jobs).toEqual([
      { src: 'lotion-x', shape: 'product' },
      { src: 'serum-x', shape: 'product' },
      { src: 'home-hero', shape: 'portrait' },
    ]);
  });
  it('один файл в списке дважды — одна работа', () => {
    expect(imageJobs({ productSrcs: ['a', 'a'], portraitSrcs: [] })).toHaveLength(1);
  });
  it('один файл в двух формах — ошибка (иначе файлы перетрут друг друга)', () => {
    expect(() => imageJobs({ productSrcs: ['a'], portraitSrcs: ['a'] })).toThrow(/a/);
  });
});

describe('формы кадра', () => {
  it('товар — квадрат 480/800/1200 (фото поставщиков, N59); первый экран 4:5 — 480/720/960', () => {
    expect(IMAGE_SHAPES.product.widths).toEqual([480, 800, 1200]);
    expect(IMAGE_SHAPES.portrait.widths).toEqual([480, 720, 960]);
    expect(IMAGE_SHAPES.product.width / IMAGE_SHAPES.product.height).toBe(1);
    expect(IMAGE_SHAPES.portrait.width / IMAGE_SHAPES.portrait.height).toBeCloseTo(4 / 5, 5);
  });
  it('srcset берёт ширины своей формы', () => {
    expect(imageSrcset('h', 'avif', 'portrait')).toBe(
      '/img/h-480.avif 480w, /img/h-720.avif 720w, /img/h-960.avif 960w',
    );
    expect(imageSrcset('p', 'jpg')).toContain('/img/p-1200.jpg 1200w');
  });
  it('imageUrl по-прежнему даёт адрес файла', () => {
    expect(imageUrl('p', 800, 'webp')).toBe('/img/p-800.webp');
  });
  it('sizes: по умолчанию свои для каждой формы', () => {
    expect(imageSizes('product')).toMatch(/640px/);
    expect(imageSizes('portrait')).toMatch(/480px/);
  });
});

describe('squareFit: как сделать квадрат из фото поставщика', () => {
  it('белый фон по углам — обрезать поля и вписать с белыми полями (высокий флакон не режем)', () => {
    expect(squareFit([255, 254])).toBe('contain');
  });
  it('фон не белый (студийная съёмка) — кадрировать по центру внимания', () => {
    expect(squareFit([236, 208])).toBe('cover');
  });
  it('хотя бы один угол не белый — кадрировать', () => {
    expect(squareFit([255, 211])).toBe('cover');
  });
});
