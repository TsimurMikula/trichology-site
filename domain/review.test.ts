import { describe, expect, it } from 'vitest';
import { MAX_PHOTOS, MAX_PHOTO_BYTES, photoProblem, sniffImage, validateReview } from './review';
import type { Product } from './schema';

const ascii = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0));

const products = [{ id: 'lotion-x' }, { id: 'serum-y' }] as unknown as Product[];

const valid = {
  name: ' Анна ',
  productId: 'lotion-x',
  rating: '5',
  weeks: '8',
  text: 'Пользуюсь два месяца, волос стало заметно меньше на расчёске.',
  contact: '1042',
};

const fieldsOf = (patch: Record<string, string>) => {
  const result = validateReview({ ...valid, ...patch }, products);
  return result.ok ? null : result.fields;
};

describe('validateReview', () => {
  it('принимает полный отзыв и приводит поля к виду для сервера', () => {
    const result = validateReview(valid, products);
    expect(result).toEqual({
      ok: true,
      review: {
        name: 'Анна',
        productId: 'lotion-x',
        rating: 5,
        weeks: 8,
        text: valid.text,
        contact: { kind: 'order', number: '1042' },
      },
    });
  });

  it('«недель» можно не писать', () => {
    const result = validateReview({ ...valid, weeks: '' }, products);
    expect(result.ok && result.review.weeks).toBeNull();
  });

  it('телефон вместо номера заказа приводится к +375…', () => {
    const result = validateReview({ ...valid, contact: '8 029 123-45-67' }, products);
    expect(result.ok && result.review.contact).toEqual({ kind: 'phone', phone: '+375291234567' });
  });

  it('номер «T143205» (заказ без базы) — тоже номер заказа', () => {
    const result = validateReview({ ...valid, contact: 't143205' }, products);
    expect(result.ok && result.review.contact).toEqual({ kind: 'order', number: 'T143205' });
  });

  it.each([
    ['name', { name: '  ' }],
    ['name', { name: 'А'.repeat(61) }],
    ['productId', { productId: 'нет-такого' }],
    ['rating', { rating: '0' }],
    ['rating', { rating: '6' }],
    ['rating', { rating: '4.5' }],
    ['rating', { rating: '' }],
    ['weeks', { weeks: '-1' }],
    ['weeks', { weeks: '300' }],
    ['weeks', { weeks: 'две' }],
    ['text', { text: 'Хорошо' }],
    ['text', { text: 'а'.repeat(1501) }],
    ['contact', { contact: '' }],
    ['contact', { contact: '12' }],
    ['contact', { contact: 'anna@mail.ru' }],
  ])('ошибка у поля %s: %j', (field, patch) => {
    expect(fieldsOf(patch)).toHaveProperty(field);
  });

  it('у ошибки есть понятный русский текст', () => {
    expect(fieldsOf({ text: 'Хорошо' })?.text).toMatch(/[а-яё]/i);
  });

  it('лишние и не строковые значения не ломают проверку', () => {
    expect(validateReview({ ...valid, extra: 'x' }, products).ok).toBe(true);
    expect(validateReview(null, products).ok).toBe(false);
    expect(validateReview({ ...valid, name: 5 }, products).ok).toBe(false);
  });
});

describe('sniffImage', () => {
  it('узнаёт JPEG, PNG и WebP по первым байтам', () => {
    expect(sniffImage(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe('image/jpeg');
    expect(sniffImage(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe(
      'image/png',
    );
    const webp = ascii('RIFF\0\0\0\0WEBPVP8 ');
    expect(sniffImage(webp)).toBe('image/webp');
  });

  it('не принимает переименованный файл: html, svg, пустое', () => {
    expect(sniffImage(ascii('<html><script>'))).toBeNull();
    expect(sniffImage(ascii('<svg xmlns='))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
});

describe('photoProblem', () => {
  it('до трёх фото по 5 МБ — можно', () => {
    expect(photoProblem([{ size: 1 }, { size: MAX_PHOTO_BYTES }])).toBeNull();
    expect(photoProblem([])).toBeNull();
  });

  it('больше трёх, пустое или тяжелее 5 МБ — текст ошибки', () => {
    expect(photoProblem(Array.from({ length: MAX_PHOTOS + 1 }, () => ({ size: 10 })))).toMatch(/3/);
    expect(photoProblem([{ size: 0 }])).toMatch(/пуст/);
    expect(photoProblem([{ size: MAX_PHOTO_BYTES + 1 }])).toMatch(/5 МБ/);
  });
});
