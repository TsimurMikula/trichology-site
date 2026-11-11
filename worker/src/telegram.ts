// POST /api/telegram — нажатия кнопок под сообщением о заказе (server.md §6, §8г).
// Порядок: метод → секрет вебхука → JSON → чат → пользователь → кнопка → заказ → статус → правка.
// Telegram получает 200 на всё, кроме неверного секрета: повторов от него не нужно.
import * as v from 'valibot';
import { remindAt, type Reminder } from '../../domain/remind';
import type { Notifier, OrderStorage } from './ports';
import { parseCallback, statusLine } from './status';

export interface TelegramDeps {
  storage: OrderStorage;
  notifier: Notifier;
  products: readonly { id: string; daysPerUnit: number | null }[];
  /** Пусто — вебхук не настроен: всё отвергается. */
  webhookSecret: string;
  chatId: string;
  /** Id пользователей Telegram, которым можно менять статусы (вы и друг). */
  allowedUserIds: readonly string[];
  now: () => Date;
  log: (entry: Record<string, string | number | boolean>) => void;
}

const callbackUpdate = v.object({
  callback_query: v.object({
    id: v.string(),
    from: v.object({ id: v.number() }),
    data: v.string(),
    message: v.object({
      message_id: v.number(),
      chat: v.object({ id: v.number() }),
      text: v.string(),
      entities: v.optional(
        v.array(v.looseObject({ type: v.string(), offset: v.number(), length: v.number() })),
        [],
      ),
      reply_markup: v.optional(v.unknown()),
    }),
  }),
});

const ok = (): Response => Response.json({ ok: true });

/** Сравнение без выхода по первому отличию. */
const sameSecret = (given: string, expected: string): boolean => {
  if (expected === '' || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
};

/** Ответы и правки — не критичны: сбой пишем в журнал, статус уже записан. */
const quietly = async (work: Promise<void>, fail: () => void): Promise<void> => {
  try {
    await work;
  } catch {
    fail();
  }
};

export async function handleTelegramUpdate(
  request: Request,
  deps: TelegramDeps,
): Promise<Response> {
  const { storage, notifier, log } = deps;
  if (request.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 });
  if (
    !sameSecret(request.headers.get('X-Telegram-Bot-Api-Secret-Token') ?? '', deps.webhookSecret)
  ) {
    log({ event: 'telegram_rejected', reason: 'secret' });
    return Response.json({ error: 'forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return ok();
  }
  const parsed = v.safeParse(callbackUpdate, body);
  if (!parsed.success) return ok(); // не нажатие кнопки — молча
  const query = parsed.output.callback_query;
  const { message } = query;

  if (String(message.chat.id) !== deps.chatId) {
    log({ event: 'telegram_rejected', reason: 'chat' });
    return ok();
  }
  const answer = (text: string): Promise<void> =>
    quietly(notifier.answerCallback(query.id, text), () => {
      log({ event: 'telegram_answer_error' });
    });

  if (!deps.allowedUserIds.includes(String(query.from.id))) {
    log({ event: 'telegram_rejected', reason: 'user' });
    await answer('Нет доступа');
    return ok();
  }
  const action = parseCallback(query.data);
  if (action === null) return ok();
  const { number, status } = action;

  let remind: Reminder | null = null;
  const now = deps.now();
  try {
    const order = await storage.find(number);
    if (order === null) {
      log({ event: 'status_missing', number });
      await answer('Заказа нет в базе — отметьте вручную');
      return ok();
    }
    if (order.status === status) {
      await answer('Уже так');
      return ok();
    }
    if (status === 'redeemed' && order.remindRefill) {
      remind = remindAt(order.lines, deps.products, now);
    }
    await storage.setStatus(number, status, now, remind?.kind === 'date' ? remind.date : null);
  } catch {
    log({ event: 'storage_error', step: 'status', number });
    await answer('Не получилось записать, нажмите ещё раз');
    return ok();
  }
  log({ event: 'status_changed', number, status });

  await quietly(
    notifier.statusChanged({
      chatId: deps.chatId,
      messageId: message.message_id,
      text: message.text,
      entities: message.entities,
      replyMarkup: message.reply_markup,
      statusLine: statusLine(status, now, remind),
    }),
    () => {
      log({ event: 'notify_error', step: 'status_edit', number });
    },
  );
  await answer('Готово');
  return ok();
}
