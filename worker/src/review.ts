// POST /api/review (тикет 11, server.md §6, §8г): отзыв с фото — другу в Telegram, на сайт его переносит друг.
// Порядок: метод и Origin → тип и размер → ловушка → поля → фото → капча → проверка заказа → уведомить.
// Файлы нигде не хранятся: тип — по первым байтам, дальше только в Telegram. В журнал — событие без текста.
import { photoProblem, sniffImage, validateReview } from '../../domain/review';
import type { Product } from '../../domain/schema';
import type { Captcha, Notifier, OrderStorage, ReviewCheck, ReviewPhoto } from './ports';

export interface ReviewDeps {
  storage: Pick<OrderStorage, 'find'>;
  notifier: Pick<Notifier, 'reviewReceived'>;
  captcha: Captcha;
  products: readonly Product[];
  allowedOrigins: readonly string[];
  now: () => Date;
  log: (entry: Record<string, string | number | boolean>) => void;
}

/** 3 фото по 5 МБ и запас на текстовые поля и границы частей. */
const MAX_BODY_BYTES = 3 * 5 * 1024 * 1024 + 64 * 1024;

const reply = (status: number, data: unknown): Response =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

const textOf = (form: FormData, key: string): string | undefined => {
  const value = form.get(key);
  return typeof value === 'string' ? value : undefined;
};

/** Сведения о заказе для друга; сбой базы отзыв не роняет. */
const checkOf = async (
  contact: { kind: 'order'; number: string } | { kind: 'phone'; phone: string },
  productId: string,
  deps: ReviewDeps,
): Promise<ReviewCheck> => {
  if (contact.kind === 'phone') return contact;
  const { number } = contact;
  try {
    const order = await deps.storage.find(number);
    return {
      kind: 'order',
      number,
      found: order !== null,
      status: order?.status ?? null,
      boughtThis: order?.lines.some((line) => line.productId === productId) ?? false,
    };
  } catch {
    deps.log({ event: 'storage_error', step: 'review_order' });
    return { kind: 'order', number, found: false, status: null, boughtThis: false };
  }
};

export async function handleReview(request: Request, deps: ReviewDeps): Promise<Response> {
  const { log } = deps;
  if (request.method !== 'POST') return reply(405, { error: 'method' });

  const origin = request.headers.get('Origin');
  const own = new URL(request.url).origin;
  if (origin === null || (origin !== own && !deps.allowedOrigins.includes(origin))) {
    log({ event: 'review_rejected', reason: 'origin' });
    return reply(403, { error: 'origin' });
  }
  if (!(request.headers.get('Content-Type') ?? '').startsWith('multipart/form-data')) {
    return reply(415, { error: 'content_type' });
  }
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) {
    log({ event: 'review_rejected', reason: 'too_large' });
    return reply(413, { error: 'too_large' });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply(400, { error: 'form' });
  }

  const honeypot = textOf(form, 'website');
  if (honeypot !== undefined && honeypot !== '') {
    log({ event: 'review_honeypot' });
    return reply(201, { ok: true });
  }

  const checked = validateReview(
    Object.fromEntries(
      ['name', 'productId', 'rating', 'weeks', 'text', 'contact'].map((key) => [
        key,
        textOf(form, key) ?? '',
      ]),
    ),
    deps.products,
  );
  if (!checked.ok) {
    log({
      event: 'review_rejected',
      reason: 'fields',
      fields: Object.keys(checked.fields).join(','),
    });
    return reply(400, { fields: checked.fields });
  }
  const { review } = checked;

  const files = form.getAll('photos').filter((item): item is File => typeof item !== 'string');
  const problem = photoProblem(files);
  if (problem !== null) {
    log({ event: 'review_rejected', reason: 'photos' });
    return reply(400, { fields: { photos: problem } });
  }
  const photos: ReviewPhoto[] = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (type === null) {
      log({ event: 'review_rejected', reason: 'photo_type' });
      return reply(400, { fields: { photos: 'Подойдут фото JPEG, PNG или WebP' } });
    }
    photos.push({ type, bytes });
  }

  // Капча обязательна: отзыв с фото уходит в Telegram, спам стоил бы другу внимания (в отличие от заказа)
  const token = textOf(form, 'captchaToken') ?? '';
  let human = false;
  try {
    human =
      token !== '' && (await deps.captcha.verify(token, request.headers.get('CF-Connecting-IP')));
  } catch {
    log({ event: 'captcha_error' });
  }
  if (!human) {
    log({ event: 'review_rejected', reason: 'captcha' });
    return reply(403, { error: 'captcha' });
  }

  const productName =
    deps.products.find((p) => p.id === review.productId)?.name ?? review.productId;
  try {
    await deps.notifier.reviewReceived({
      review,
      productName,
      photos,
      receivedAt: deps.now(),
      check: await checkOf(review.contact, review.productId, deps),
    });
  } catch {
    log({ event: 'notify_error', step: 'review' });
    return reply(503, { error: 'unavailable' });
  }
  log({ event: 'review_received', photos: photos.length });
  return reply(201, { ok: true });
}
