// Хранилище заказов в D1 (миграции — worker/migrations).
import type { NewOrder, OrderStorage } from '../ports';

const NUMBER_OFFSET = 1000; // номер заказа = id + 1000: первый — 1001

const count = (row: { n: number } | null): number => row?.n ?? 0;

export class D1Storage implements OrderStorage {
  constructor(private readonly db: D1Database) {}

  async save(o: NewOrder): Promise<{ number: string; created: boolean }> {
    const inserted = await this.db
      .prepare(
        `INSERT INTO orders (client_order_id, created_at, name, phone, city, postal_index, lines,
           goods, discount, delivery, total, promo_code, promo_status, remind_refill, attribution,
           ip_hash, captcha_ok)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (client_order_id) DO NOTHING
         RETURNING id`,
      )
      .bind(
        o.clientOrderId,
        o.createdAt.toISOString(),
        o.recipient.name,
        o.recipient.phone,
        o.office.city,
        o.office.index,
        JSON.stringify(o.lines),
        o.goods,
        o.discount,
        o.delivery,
        o.total,
        o.promo?.code ?? null,
        o.promo?.status ?? null,
        o.remindRefill ? 1 : 0,
        JSON.stringify(o.attribution),
        o.ipHash,
        o.captchaOk ? 1 : 0,
      )
      .first<{ id: number }>();
    if (inserted) return { number: String(inserted.id + NUMBER_OFFSET), created: true };

    const existing = await this.db
      .prepare('SELECT id FROM orders WHERE client_order_id = ?')
      .bind(o.clientOrderId)
      .first<{ id: number }>();
    if (!existing) throw new Error('order conflict without existing row');
    return { number: String(existing.id + NUMBER_OFFSET), created: false };
  }

  async recentCountByIp(ipHash: string, since: Date): Promise<number> {
    return count(
      await this.db
        .prepare('SELECT COUNT(*) AS n FROM orders WHERE ip_hash = ? AND created_at >= ?')
        .bind(ipHash, since.toISOString())
        .first<{ n: number }>(),
    );
  }

  async refusalsByPhone(phone: string): Promise<number> {
    return count(
      await this.db
        .prepare("SELECT COUNT(*) AS n FROM orders WHERE phone = ? AND status = 'refused'")
        .bind(phone)
        .first<{ n: number }>(),
    );
  }
}
