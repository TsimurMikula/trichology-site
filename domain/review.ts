// Отзыв: проверка полей, фото и рейтинг. Общий для сайта (ошибки у полей) и сервера (handleReview).
import * as v from 'valibot';
import { normalizePhone } from './order';
import type { Product } from './schema';

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export type ReviewContact = { kind: 'order'; number: string } | { kind: 'phone'; phone: string };

/** «1042» или «T143205» (заказ, когда база не работала) — номер заказа; иначе — белорусский телефон. */
const parseContact = (input: string): ReviewContact | null => {
  const text = input.trim().replace(/^№\s*/, '');
  if (/^(?:\d{4,6}|T\d{6})$/i.test(text)) return { kind: 'order', number: text.toUpperCase() };
  const phone = normalizePhone(text);
  return phone.ok ? { kind: 'phone', phone: phone.phone } : null;
};

const CONTACT_ERROR = 'Напишите номер заказа (например, 1042) или телефон, на который заказывали';

const reviewSchema = v.object({
  name: v.pipe(
    v.string('Напишите имя'),
    v.transform((s) => s.trim().replace(/\s+/g, ' ')),
    v.nonEmpty('Напишите имя'),
    v.maxLength(60, 'Не длиннее 60 знаков'),
  ),
  productId: v.pipe(v.string('Выберите товар'), v.nonEmpty('Выберите товар'), v.maxLength(64)),
  rating: v.pipe(
    v.string('Поставьте оценку'),
    v.regex(/^[1-5]$/, 'Поставьте оценку от 1 до 5'),
    v.transform(Number),
  ),
  weeks: v.pipe(
    v.optional(v.string(), ''),
    v.trim(),
    v.check(
      (s) => s === '' || (/^\d{1,3}$/.test(s) && Number(s) <= 104),
      'Недель — число от 0 до 104',
    ),
    v.transform((s) => (s === '' ? null : Number(s))),
  ),
  text: v.pipe(
    v.string('Напишите отзыв'),
    v.transform((s) => s.trim()),
    v.minLength(20, 'Расскажите чуть подробнее — хотя бы пару предложений'),
    v.maxLength(1500, 'Не длиннее 1500 знаков'),
  ),
  contact: v.pipe(
    v.string(CONTACT_ERROR),
    v.rawTransform(({ dataset, addIssue, NEVER }) => {
      const contact = parseContact(dataset.value);
      if (contact === null) {
        addIssue({ message: CONTACT_ERROR });
        return NEVER;
      }
      return contact;
    }),
  ),
});

export type ReviewRequest = v.InferOutput<typeof reviewSchema>;
export type ReviewField = 'name' | 'productId' | 'rating' | 'weeks' | 'text' | 'contact' | 'form';
export type ReviewErrors = Partial<Record<ReviewField, string>>;
export type ReviewResult =
  { ok: true; review: ReviewRequest } | { ok: false; fields: ReviewErrors };

const FIELDS: readonly ReviewField[] = ['name', 'productId', 'rating', 'weeks', 'text', 'contact'];

/** Поля формы (строки, как из FormData) → отзыв или ошибки у полей. Товар — из `products.json`. */
export const validateReview = (input: unknown, products: readonly Product[]): ReviewResult => {
  const parsed = v.safeParse(reviewSchema, input);
  if (!parsed.success) {
    const fields: ReviewErrors = {};
    for (const issue of parsed.issues) {
      const path = v.getDotPath(issue) ?? '';
      const field = FIELDS.find((f) => f === path) ?? 'form';
      fields[field] ??= issue.message;
    }
    return { ok: false, fields };
  }
  const { productId } = parsed.output;
  if (!products.some((p) => p.id === productId)) {
    return { ok: false, fields: { productId: 'Такого товара нет — выберите из списка' } };
  }
  return { ok: true, review: parsed.output };
};

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  signature.every((byte, i) => bytes[offset + i] === byte);

/** Тип картинки по первым байтам, а не по имени и заголовку: переименованный файл не пройдёт. */
export const sniffImage = (head: Uint8Array): ImageType | null => {
  if (startsWith(head, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // RIFF....WEBP
  if (startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return null;
};

/** Число и размер файлов; null — можно. Тип проверяется отдельно (`sniffImage`). */
export const photoProblem = (files: readonly { size: number }[]): string | null => {
  if (files.length > MAX_PHOTOS) return `Не больше ${String(MAX_PHOTOS)} фото`;
  if (files.some((f) => f.size === 0)) return 'Один из файлов пустой';
  if (files.some((f) => f.size > MAX_PHOTO_BYTES)) return 'Каждое фото — не больше 5 МБ';
  return null;
};
