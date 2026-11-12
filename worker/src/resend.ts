// Досылка заказов, не дошедших до чата (ADR 0004): база записала, а Telegram не ответил.
// Расписание (wrangler.jsonc → triggers) раз в 10 минут; /api/health — тревога для монитора.
import type { Notifier, OrderStorage, SavedOrder } from './ports';

export interface ResendDeps {
  storage: OrderStorage;
  notifier: Notifier;
  now: () => Date;
  log: (entry: Record<string, string | number | boolean>) => void;
}

/** Свежие заказы ещё отправляет сам запрос — не трогаем, иначе другу придёт дубль. */
const RESEND_AFTER_MS = 2 * 60 * 1000;
/** Дольше — досылка не справляется (Telegram лежит, неверный чат): тревога. */
const ALARM_AFTER_MS = 15 * 60 * 1000;
const BATCH = 10;

const minus = (date: Date, ms: number): Date => new Date(date.getTime() - ms);

export async function resendUnnotified(deps: ResendDeps): Promise<void> {
  const { storage, notifier, log } = deps;
  const now = deps.now();
  let pending: SavedOrder[];
  try {
    pending = await storage.unnotified(minus(now, RESEND_AFTER_MS), BATCH);
  } catch {
    log({ event: 'storage_error', step: 'unnotified' });
    return;
  }
  for (const order of pending) {
    const { number } = order;
    try {
      const refusals = await storage.refusalsByPhone(order.recipient.phone);
      await notifier.orderPlaced({ ...order, stored: true, refusals, delayed: true });
    } catch {
      // Telegram не отвечает — остальные не шлём, следующий запуск попробует снова
      log({ event: 'notify_error', step: 'resend', number });
      return;
    }
    try {
      await storage.markNotified(number, now);
    } catch {
      log({ event: 'storage_error', step: 'mark_notified', number });
    }
    log({ event: 'order_resent', number });
  }
}

const json = (status: number, data: unknown): Response =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

/** Для внешнего монитора: 503 — база недоступна или заказ давно не дошёл до чата. */
export async function health(deps: ResendDeps): Promise<Response> {
  let stale: SavedOrder[];
  try {
    stale = await deps.storage.unnotified(minus(deps.now(), ALARM_AFTER_MS), 1);
  } catch {
    return json(503, { ok: false, error: 'storage' });
  }
  return stale.length > 0
    ? json(503, { ok: false, error: 'unnotified_orders' })
    : json(200, { ok: true });
}
