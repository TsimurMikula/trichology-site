import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryNotifier, MemoryStorage } from './adapters/memory';
import type { NewOrder } from './ports';
import { health, resendUnnotified, type ResendDeps } from './resend';

const NOW = new Date('2026-11-12T12:00:00Z');
const minutesAgo = (m: number): Date => new Date(NOW.getTime() - m * 60_000);

const order = (patch: Partial<NewOrder> = {}): NewOrder => ({
  clientOrderId: 'order-a',
  createdAt: minutesAgo(5),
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
  ipHash: 'ip-1',
  captchaOk: true,
  ...patch,
});

let storage: MemoryStorage;
let notifier: MemoryNotifier;
let logs: Record<string, unknown>[];
let deps: ResendDeps;

beforeEach(() => {
  storage = new MemoryStorage();
  notifier = new MemoryNotifier();
  logs = [];
  deps = { storage, notifier, now: () => NOW, log: (entry) => logs.push(entry) };
});

describe('resendUnnotified — досылка заказов, не дошедших до чата', () => {
  it('досылает сохранённый заказ с пометкой «с задержкой» и помечает его отправленным', async () => {
    await storage.save(order());

    await resendUnnotified(deps);

    expect(notifier.placed).toHaveLength(1);
    expect(notifier.placed[0]).toMatchObject({ number: '1001', stored: true, delayed: true });
    expect(await storage.unnotified(NOW, 10)).toEqual([]);
    expect(logs).toContainEqual({ event: 'order_resent', number: '1001' });
  });

  it('не трогает отправленные и совсем свежие заказы (их ещё отправляет сам запрос)', async () => {
    await storage.save(order({ clientOrderId: 'sent-1' }));
    await storage.markNotified('1001', minutesAgo(4));
    await storage.save(order({ clientOrderId: 'fresh-1', createdAt: minutesAgo(1) }));

    await resendUnnotified(deps);

    expect(notifier.placed).toEqual([]);
  });

  it('передаёт другу число отказов этого телефона', async () => {
    await storage.save(order({ clientOrderId: 'old-1' }));
    await storage.setStatus('1001', 'refused', minutesAgo(4), null);
    await storage.markNotified('1001', minutesAgo(4));
    await storage.save(order({ clientOrderId: 'new-1' }));

    await resendUnnotified(deps);

    expect(notifier.placed[0]).toMatchObject({ number: '1002', refusals: 1 });
  });

  it('Telegram недоступен — заказ остаётся неотправленным, следующий запуск пробует снова', async () => {
    await storage.save(order({ clientOrderId: 'a' }));
    await storage.save(order({ clientOrderId: 'b' }));
    notifier.failing = true;

    await resendUnnotified(deps);

    expect(await storage.unnotified(NOW, 10)).toHaveLength(2);
    expect(logs).toContainEqual({ event: 'notify_error', step: 'resend', number: '1001' });
    // После первой ошибки не долбим Telegram остальными заказами
    expect(logs.filter((l) => l['event'] === 'notify_error')).toHaveLength(1);
  });

  it('база недоступна — пишет в журнал и не падает', async () => {
    storage.failing = true;

    await expect(resendUnnotified(deps)).resolves.toBeUndefined();
    expect(logs).toContainEqual({ event: 'storage_error', step: 'unnotified' });
  });
});

describe('health — для внешнего монитора', () => {
  it('всё дошло — 200 { ok: true }', async () => {
    await storage.save(order());
    await storage.markNotified('1001', minutesAgo(4));

    const response = await health(deps);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('заказ не дошёл до чата больше 15 минут — 503, монитор поднимет тревогу', async () => {
    await storage.save(order({ createdAt: minutesAgo(16) }));

    const response = await health(deps);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: 'unnotified_orders' });
  });

  it('недавний неотправленный заказ — ещё не тревога (досылка идёт раз в 10 минут)', async () => {
    await storage.save(order({ createdAt: minutesAgo(5) }));

    expect((await health(deps)).status).toBe(200);
  });

  it('база недоступна — 503', async () => {
    storage.failing = true;

    const response = await health(deps);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: 'storage' });
  });
});
