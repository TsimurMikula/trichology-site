// Хранилище заказов в D1 (миграции — worker/migrations).
import type { NewOrder, OrderStatus, OrderStorage, StoredOrder } from '../ports';

const NUMBER_OFFSET = 1000; // номер заказа = id + 1000: первый — 1001

// Колонка времени статуса; список закрытый — в запрос подставляются только эти имена.
const STATUS_TIME: Record<Exclude<OrderStatus, 'new'>, string> = {
  confirmed: 'confirmed_at',
  sent: 'sent_at',
  redeemed: 'redeemed_at',
  refused: 'refused_at',
  cancelled: 'cancelled_at',
};

/** «1001» → id 1; всё остальное («T143205») в базе не искать. */
const idOf = (number: string): number | null =>
  /^\d{1,12}$/.test(number) && Number(number) > NUMBER_OFFSET
    ? Number(number) - NUMBER_OFFSET
    : null;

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

  async find(number: string): Promise<StoredOrder | null> {
    const id = idOf(number);
    if (id === null) return null;
    const row = await this.db
      .prepare('SELECT status, remind_refill, lines FROM orders WHERE id = ?')
      .bind(id)
      .first<{ status: OrderStatus; remind_refill: number; lines: string }>();
    if (!row) return null;
    const lines = (JSON.parse(row.lines) as { productId: string; units: number }[]).map(
      ({ productId, units }) => ({ productId, units }),
    );
    return { status: row.status, remindRefill: row.remind_refill === 1, lines };
  }

  async setStatus(
    number: string,
    status: OrderStatus,
    at: Date,
    remindAt: string | null,
  ): Promise<void> {
    const id = idOf(number);
    if (id === null) throw new Error('order number is not stored');
    const column = status === 'new' ? null : STATUS_TIME[status];
    await this.db
      .prepare(
        `UPDATE orders SET status = ?, remind_at = ?${column ? `, ${column} = ?` : ''} WHERE id = ?`,
      )
      .bind(...[status, remindAt, ...(column ? [at.toISOString()] : []), id])
      .run();
  }
}
