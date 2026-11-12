// POST /api/order (server.md §6, ADR 0004): заказ не теряется, капча мягкая, сумму считает сервер.
// Порядок: метод и Origin → размер → JSON → ловушка → лимит по адресу → поля → капча → наличие →
// сумма → сохранить → уведомить. В журнал — номер и событие, без телефона, имени и адреса.
import { validateOrder } from '../../domain/order';
import { orderable, orderTotal, type Shop } from '../../domain/pricing';
import { MINSK_OFFSET_MS } from '../../domain/time';
import type { Captcha, NewOrder, Notifier, OrderStorage, PlacedOrder } from './ports';

export interface OrderDeps {
  storage: OrderStorage;
  notifier: Notifier;
  captcha: Captcha;
  shop: Shop;
  /** Кроме своего адреса: например, http://localhost:4200 при `npm run dev`. */
  allowedOrigins: readonly string[];
  ipSalt: string;
  now: () => Date;
  log: (entry: Record<string, string | number | boolean>) => void;
}

const MAX_BODY_BYTES = 10 * 1024;
const LIMIT_ORDERS = 5;
const LIMIT_WINDOW_MS = 10 * 60 * 1000;

const reply = (status: number, data: unknown): Response =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

/** Читает тело, но не больше лимита: null — слишком большое. */
const readLimited = async (request: Request): Promise<string | null> => {
  const declared = Number(request.headers.get('Content-Length') ?? 0);
  if (declared > MAX_BODY_BYTES) return null;
  if (!request.body) return '';
  const reader = (request.body as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
};

const sha256Hex = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** Номер, когда база недоступна: «T» + время Минска ЧЧММСС. */
const fallbackNumber = (now: Date): string =>
  `T${new Date(now.getTime() + MINSK_OFFSET_MS).toISOString().slice(11, 19).replaceAll(':', '')}`;

/** Ловушке отвечаем как настоящему заказу, чтобы бот не понял, что пойман. */
const fakeNumber = (): string => String(1001 + Math.floor(Math.random() * 8999));

/** Сбой адаптера не должен ронять заказ: значение по умолчанию + запись в журнал. */
const attempt = async <T>(
  work: () => Promise<T>,
  fallback: T,
  onError: () => void,
): Promise<{ value: T; ok: boolean }> => {
  try {
    return { value: await work(), ok: true };
  } catch {
    onError();
    return { value: fallback, ok: false };
  }
};

export async function handleOrder(request: Request, deps: OrderDeps): Promise<Response> {
  const { storage, notifier, log } = deps;
  if (request.method !== 'POST') return reply(405, { error: 'method' });

  const origin = request.headers.get('Origin');
  const own = new URL(request.url).origin;
  if (origin === null || (origin !== own && !deps.allowedOrigins.includes(origin))) {
    log({ event: 'order_rejected', reason: 'origin' });
    return reply(403, { error: 'origin' });
  }
  if (!(request.headers.get('Content-Type') ?? '').startsWith('application/json')) {
    return reply(415, { error: 'content_type' });
  }

  const raw = await readLimited(request);
  if (raw === null) {
    log({ event: 'order_rejected', reason: 'too_large' });
    return reply(413, { error: 'too_large' });
  }
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch {
    return reply(400, { error: 'json' });
  }

  const honeypot = (input as { website?: unknown } | null)?.website;
  if (typeof honeypot === 'string' && honeypot !== '') {
    log({ event: 'order_honeypot' });
    return reply(201, { number: fakeNumber() });
  }

  const now = deps.now();
  const ip = request.headers.get('CF-Connecting-IP');
  const ipHash = await sha256Hex(`${deps.ipSalt}:${ip ?? 'none'}`);
  const recent = await attempt(
    () => storage.recentCountByIp(ipHash, new Date(now.getTime() - LIMIT_WINDOW_MS)),
    0,
    () => {
      log({ event: 'storage_error', step: 'limit' });
    },
  );
  if (recent.value >= LIMIT_ORDERS) {
    log({ event: 'order_rejected', reason: 'rate_limit' });
    return reply(429, { error: 'rate_limit' });
  }

  const checked = validateOrder(input, deps.shop.products);
  if (!checked.ok) {
    log({
      event: 'order_rejected',
      reason: 'fields',
      fields: Object.keys(checked.fields).join(','),
    });
    return reply(400, { fields: checked.fields });
  }
  const order = checked.order;

  const unavailable = order.lines
    .filter((line) => !orderable(line, deps.shop.products))
    .map((line) => line.productId);
  if (unavailable.length > 0) {
    log({ event: 'order_rejected', reason: 'unavailable' });
    return reply(422, { productIds: unavailable });
  }

  const total = orderTotal(order, deps.shop);
  if (total.total !== order.clientTotal) {
    log({ event: 'order_rejected', reason: 'total_mismatch' });
    return reply(409, { total: total.total });
  }

  // Капча и прошлые отказы — только для заказа, который примем; оба запроса сразу.
  const [captcha, refusals] = await Promise.all([
    attempt(
      () =>
        order.captchaToken === null
          ? Promise.resolve(false)
          : deps.captcha.verify(order.captchaToken, ip),
      false,
      () => {
        log({ event: 'captcha_error' });
      },
    ),
    attempt(
      () => storage.refusalsByPhone(order.recipient.phone),
      0,
      () => {
        log({ event: 'storage_error', step: 'refusals' });
      },
    ),
  ]);

  const newOrder: NewOrder = {
    clientOrderId: order.clientOrderId,
    createdAt: now,
    recipient: order.recipient,
    office: order.office,
    lines: total.lines,
    goods: total.goods,
    discount: total.discount,
    delivery: total.delivery,
    total: total.total,
    promo: total.promo,
    remindRefill: order.remindRefill,
    attribution: order.attribution,
    ipHash,
    captchaOk: captcha.value,
  };

  const saved = await attempt(
    () => storage.save(newOrder),
    { number: fallbackNumber(now), created: true },
    () => {
      log({ event: 'storage_error', step: 'save' });
    },
  );
  const { number, created } = saved.value;
  if (!created) {
    log({ event: 'order_repeat', number });
    return reply(200, { number, total: total.total });
  }

  const placed: PlacedOrder = { ...newOrder, number, stored: saved.ok, refusals: refusals.value };
  const notified = await attempt(
    () => notifier.orderPlaced(placed),
    undefined,
    () => {
      log({ event: 'notify_error', number });
    },
  );
  if (saved.ok && notified.ok) {
    // Не записали пометку — расписание дошлёт ещё раз с пометкой «с задержкой»
    await attempt(
      () => storage.markNotified(number, now),
      undefined,
      () => {
        log({ event: 'storage_error', step: 'mark_notified', number });
      },
    );
  }
  if (!saved.ok && !notified.ok) {
    log({ event: 'order_lost', number });
    return reply(503, { error: 'unavailable' });
  }
  if (!saved.ok) {
    await attempt(
      () => notifier.alert(`⚠ Заказ ${number} не сохранён в базе — запишите его вручную.`),
      undefined,
      () => {
        log({ event: 'notify_error', step: 'alert', number });
      },
    );
  }
  log({
    event: 'order_placed',
    number,
    stored: saved.ok,
    notified: notified.ok,
    captcha: captcha.value,
  });
  return reply(201, { number, total: total.total });
}
