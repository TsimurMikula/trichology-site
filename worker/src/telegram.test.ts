import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryNotifier, MemoryStorage } from './adapters/memory';
import type { NewOrder } from './ports';
import { handleTelegramUpdate, type TelegramDeps } from './telegram';

const SECRET = 'hook-secret';
const CHAT = '-1001';
const FRIEND = 111;

const products = [
  { id: 'lotion', daysPerUnit: 28 },
  { id: 'pipette', daysPerUnit: null },
];

const newOrder = (patch: Partial<NewOrder> = {}): NewOrder => ({
  clientOrderId: 'o-1',
  createdAt: new Date('2026-11-11T12:00:00Z'),
  recipient: { name: 'Иванова Анна', phone: '+375291234567' },
  office: { city: 'Минск', index: null },
  lines: [{ productId: 'lotion', name: 'Лосьон', units: 3, price: 27000, gift: null }],
  goods: 27000,
  discount: 0,
  delivery: 500,
  total: 27500,
  promo: null,
  remindRefill: true,
  attribution: {},
  ipHash: 'h',
  captchaOk: true,
  ...patch,
});

const replyMarkup = { inline_keyboard: [[{ text: 'Написать', url: 'https://t.me/x' }]] };

const press = (
  data: string,
  {
    secret = SECRET,
    chat = CHAT,
    user = FRIEND,
  }: { secret?: string; chat?: string; user?: number } = {},
): Request =>
  new Request('https://gustota.test/api/telegram', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret },
    body: JSON.stringify({
      update_id: 1,
      callback_query: {
        id: 'cb-1',
        from: { id: user },
        data,
        message: {
          message_id: 77,
          chat: { id: Number(chat) },
          text: '🟢 Заказ 1001\nтело',
          entities: [{ type: 'bold', offset: 2, length: 5 }],
          reply_markup: replyMarkup,
        },
      },
    }),
  });

let storage: MemoryStorage;
let notifier: MemoryNotifier;
let logs: Record<string, unknown>[];
let deps: TelegramDeps;

beforeEach(async () => {
  storage = new MemoryStorage();
  notifier = new MemoryNotifier();
  logs = [];
  deps = {
    storage,
    notifier,
    products,
    webhookSecret: SECRET,
    chatId: CHAT,
    allowedUserIds: [String(FRIEND), '222'],
    now: () => new Date('2026-11-14T10:00:00Z'),
    log: (e) => logs.push(e),
  };
  await storage.save(newOrder()); // № 1001
});

const untouched = (): void => {
  expect(storage.orders[0]?.status).toBe('new');
  expect(notifier.edits).toEqual([]);
};

describe('handleTelegramUpdate — защита', () => {
  it('чужой секрет → 403, ничего не меняется', async () => {
    const res = await handleTelegramUpdate(press('s:1001:confirmed', { secret: 'wrong' }), deps);
    expect(res.status).toBe(403);
    untouched();
  });

  it('секрет не настроен → всё игнорируется', async () => {
    const res = await handleTelegramUpdate(press('s:1001:confirmed', { secret: '' }), {
      ...deps,
      webhookSecret: '',
    });
    expect(res.status).toBe(403);
    untouched();
  });

  it('чужой чат → 200 и игнор, без ответа', async () => {
    const res = await handleTelegramUpdate(press('s:1001:confirmed', { chat: '-999' }), deps);
    expect(res.status).toBe(200);
    untouched();
    expect(notifier.answers).toEqual([]);
  });

  it('пользователь не из списка → игнор, ему «нет доступа»', async () => {
    const res = await handleTelegramUpdate(press('s:1001:confirmed', { user: 999 }), deps);
    expect(res.status).toBe(200);
    untouched();
    expect(notifier.answers).toEqual(['Нет доступа']);
  });

  it('не нажатие кнопки, битые данные и мусор → 200, ничего не меняется', async () => {
    const message = new Request('https://gustota.test/api/telegram', {
      method: 'POST',
      headers: { 'X-Telegram-Bot-Api-Secret-Token': SECRET },
      body: JSON.stringify({ update_id: 2, message: { text: 'привет' } }),
    });
    for (const request of [message, press('s:1001:drop'), press('junk')]) {
      expect((await handleTelegramUpdate(request, deps)).status).toBe(200);
    }
    const garbage = new Request('https://gustota.test/api/telegram', {
      method: 'POST',
      headers: { 'X-Telegram-Bot-Api-Secret-Token': SECRET },
      body: '{',
    });
    expect((await handleTelegramUpdate(garbage, deps)).status).toBe(200);
    untouched();
  });

  it('не POST → 405', async () => {
    const res = await handleTelegramUpdate(new Request('https://gustota.test/api/telegram'), deps);
    expect(res.status).toBe(405);
  });
});

describe('handleTelegramUpdate — кнопка', () => {
  it('меняет статус в хранилище и правит сообщение, кнопки остаются', async () => {
    const res = await handleTelegramUpdate(press('s:1001:confirmed'), deps);
    expect(res.status).toBe(200);
    expect(storage.orders[0]).toMatchObject({
      status: 'confirmed',
      statusAt: new Date('2026-11-14T10:00:00Z'),
      remindAt: null,
    });
    expect(notifier.edits).toEqual([
      {
        chatId: CHAT,
        messageId: 77,
        text: '🟢 Заказ 1001\nтело',
        entities: [{ type: 'bold', offset: 2, length: 5 }],
        replyMarkup,
        statusLine: '✅ Подтверждён 14.11',
      },
    ]);
    expect(notifier.answers).toEqual(['Готово']);
  });

  it('выкуплен + «напомнить» → дата докупки', async () => {
    await handleTelegramUpdate(press('s:1001:redeemed'), deps);
    expect(storage.orders[0]).toMatchObject({ status: 'redeemed', remindAt: '2027-01-30' });
    expect(notifier.edits[0]?.statusLine).toBe('💰 Выкуплен 14.11 · 🔔 напомнить 30.01');
  });

  it('выкуплен без daysPerUnit → «напомнить вручную», даты нет', async () => {
    storage.orders[0]!.lines = [
      { productId: 'pipette', name: 'Пипетка', units: 1, price: 100, gift: null },
    ];
    await handleTelegramUpdate(press('s:1001:redeemed'), deps);
    expect(storage.orders[0]).toMatchObject({ status: 'redeemed', remindAt: null });
    expect(notifier.edits[0]?.statusLine).toBe('💰 Выкуплен 14.11 · 🔔 напомнить вручную');
  });

  it('выкуплен без галочки «напомнить» → без напоминания', async () => {
    storage.orders[0]!.remindRefill = false;
    await handleTelegramUpdate(press('s:1001:redeemed'), deps);
    expect(storage.orders[0]).toMatchObject({ status: 'redeemed', remindAt: null });
    expect(notifier.edits[0]?.statusLine).toBe('💰 Выкуплен 14.11');
  });

  it('смена выкупа на отказ снимает напоминание', async () => {
    await handleTelegramUpdate(press('s:1001:redeemed'), deps);
    await handleTelegramUpdate(press('s:1001:refused'), deps);
    expect(storage.orders[0]).toMatchObject({ status: 'refused', remindAt: null });
  });

  it('тот же статус повторно — без изменений и без правки', async () => {
    await handleTelegramUpdate(press('s:1001:sent'), deps);
    notifier.edits.length = 0;
    await handleTelegramUpdate(press('s:1001:sent'), deps);
    expect(notifier.edits).toEqual([]);
    expect(notifier.answers.at(-1)).toBe('Уже так');
  });

  it('заказа нет в базе (T…) → «нет в базе», сообщение не трогаем', async () => {
    await handleTelegramUpdate(press('s:T143205:sent'), deps);
    expect(notifier.edits).toEqual([]);
    expect(notifier.answers).toEqual(['Заказа нет в базе — отметьте вручную']);
  });

  it('база недоступна → статус не записан, сообщение не правим, 200', async () => {
    storage.failing = true;
    const res = await handleTelegramUpdate(press('s:1001:sent'), deps);
    expect(res.status).toBe(200);
    expect(notifier.edits).toEqual([]);
    expect(notifier.answers).toEqual(['Не получилось записать, нажмите ещё раз']);
  });

  it('правка сообщения не удалась → статус всё равно записан', async () => {
    notifier.failing = true;
    const res = await handleTelegramUpdate(press('s:1001:sent'), deps);
    expect(res.status).toBe(200);
    expect(storage.orders[0]?.status).toBe('sent');
  });

  it('в журнале — номер и статус, без личных данных', async () => {
    await handleTelegramUpdate(press('s:1001:sent'), deps);
    const text = JSON.stringify(logs);
    expect(text).toContain('1001');
    expect(text).not.toContain('Иванова');
    expect(text).not.toContain('+375');
  });
});
