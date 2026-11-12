// Адаптер D1 на настоящей D1 (workerd локально, база в памяти) — через getPlatformProxy из wrangler.
import { readdirSync, readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NewOrder } from '../ports';
import { D1Storage } from './d1';

let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
let storage: D1Storage;

beforeAll(async () => {
  proxy = await getPlatformProxy<{ DB: D1Database }>({ environment: 'test', persist: false });
  // Все миграции по порядку, как `wrangler d1 migrations apply`
  for (const file of readdirSync('worker/migrations').sort()) {
    const sql = readFileSync(`worker/migrations/${file}`, 'utf8').replace(/--.*$/gm, '');
    for (const statement of sql
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean)) {
      await proxy.env.DB.prepare(statement).run();
    }
  }
  storage = new D1Storage(proxy.env.DB);
}, 60_000);

afterAll(async () => {
  await proxy.dispose();
});

const order = (patch: Partial<NewOrder> = {}): NewOrder => ({
  clientOrderId: 'order-a',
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
  ipHash: 'ip-1',
  captchaOk: true,
  ...patch,
});

describe('D1Storage', () => {
  it('вставка: номера с 1001 по порядку; повтор clientOrderId — тот же номер (ON CONFLICT)', async () => {
    expect(await storage.save(order())).toEqual({ number: '1001', created: true });
    expect(await storage.save(order({ clientOrderId: 'order-b' }))).toEqual({
      number: '1002',
      created: true,
    });
    expect(await storage.save(order())).toEqual({ number: '1001', created: false });
  });

  it('счёт заказов по адресу за окно времени', async () => {
    await storage.save(
      order({ clientOrderId: 'old', ipHash: 'ip-2', createdAt: new Date('2026-11-11T11:00:00Z') }),
    );
    await storage.save(
      order({ clientOrderId: 'new', ipHash: 'ip-2', createdAt: new Date('2026-11-11T11:55:00Z') }),
    );
    expect(await storage.recentCountByIp('ip-2', new Date('2026-11-11T11:50:00Z'))).toBe(1);
    expect(await storage.recentCountByIp('ip-x', new Date('2026-11-11T11:50:00Z'))).toBe(0);
  });

  it('отказы по телефону', async () => {
    await storage.save(
      order({
        clientOrderId: 'refused',
        recipient: { name: 'Петров Пётр', phone: '+375331112233' },
      }),
    );
    expect(await storage.refusalsByPhone('+375331112233')).toBe(0);
    await proxy.env.DB.prepare(
      "UPDATE orders SET status = 'refused' WHERE client_order_id = 'refused'",
    ).run();
    expect(await storage.refusalsByPhone('+375331112233')).toBe(1);
  });

  it('статус: find видит заказ, setStatus пишет статус, время и напоминание', async () => {
    const { number } = await storage.save(order({ clientOrderId: 'status-1' }));
    expect(await storage.find(number)).toEqual({
      status: 'new',
      remindRefill: true,
      lines: [{ productId: 'lotion', units: 3 }],
    });
    await storage.setStatus(number, 'redeemed', new Date('2026-11-14T10:00:00Z'), '2027-01-30');
    expect(await storage.find(number)).toMatchObject({ status: 'redeemed' });
    const row = await proxy.env.DB.prepare('SELECT redeemed_at, remind_at FROM orders WHERE id = ?')
      .bind(Number(number) - 1000)
      .first();
    expect(row).toEqual({ redeemed_at: '2026-11-14T10:00:00.000Z', remind_at: '2027-01-30' });
  });

  it('неотправленные в чат: заказ целиком, старые первыми; после markNotified — нет', async () => {
    const { number } = await storage.save(
      order({
        clientOrderId: 'unnotified-1',
        createdAt: new Date('2026-11-01T09:00:00Z'),
        office: { city: 'Гомель', index: '246000' },
        promo: { code: 'ANNA10', partner: 'Анна, блогер', status: 'applied' },
        discount: 2700,
        attribution: { source: 'instagram', entry: '/tovar/x' },
        captchaOk: false,
      }),
    );
    const pending = await storage.unnotified(new Date('2026-11-01T10:00:00Z'), 10);
    expect(pending).toEqual([
      {
        ...order({
          clientOrderId: 'unnotified-1',
          createdAt: new Date('2026-11-01T09:00:00Z'),
          office: { city: 'Гомель', index: '246000' },
          promo: { code: 'ANNA10', partner: 'Анна, блогер', status: 'applied' },
          discount: 2700,
          attribution: { source: 'instagram', entry: '/tovar/x' },
          captchaOk: false,
        }),
        number,
      },
    ]);
    // Заказы, созданные позже границы, не берём
    expect(await storage.unnotified(new Date('2026-11-01T08:00:00Z'), 10)).toEqual([]);

    await storage.markNotified(number, new Date('2026-11-01T09:20:00Z'));
    expect(await storage.unnotified(new Date('2026-11-01T10:00:00Z'), 10)).toEqual([]);
  });

  it('find: неизвестный и небазовый номер → null', async () => {
    expect(await storage.find('999999')).toBeNull();
    expect(await storage.find('T143205')).toBeNull();
  });
});
