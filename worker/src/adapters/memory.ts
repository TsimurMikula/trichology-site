// Адаптеры «в памяти»: тесты и локальный запуск без базы и Telegram.
import type { Captcha, NewOrder, Notifier, OrderStatus, OrderStorage, PlacedOrder } from '../ports';

const FIRST_NUMBER = 1001;

export class MemoryStorage implements OrderStorage {
  readonly orders: (NewOrder & { number: string; status: OrderStatus })[] = [];
  /** true — каждый вызов падает, как недоступная база. */
  failing = false;

  private check(): void {
    if (this.failing) throw new Error('storage unavailable');
  }

  save(order: NewOrder): Promise<{ number: string; created: boolean }> {
    this.check();
    const existing = this.orders.find((o) => o.clientOrderId === order.clientOrderId);
    if (existing) return Promise.resolve({ number: existing.number, created: false });
    const number = String(FIRST_NUMBER + this.orders.length);
    this.orders.push({ ...order, number, status: 'new' });
    return Promise.resolve({ number, created: true });
  }

  recentCountByIp(ipHash: string, since: Date): Promise<number> {
    this.check();
    return Promise.resolve(
      this.orders.filter((o) => o.ipHash === ipHash && o.createdAt >= since).length,
    );
  }

  refusalsByPhone(phone: string): Promise<number> {
    this.check();
    return Promise.resolve(
      this.orders.filter((o) => o.recipient.phone === phone && o.status === 'refused').length,
    );
  }
}

export class MemoryNotifier implements Notifier {
  readonly placed: PlacedOrder[] = [];
  readonly alerts: string[] = [];
  failing = false;

  orderPlaced(order: PlacedOrder): Promise<void> {
    if (this.failing) return Promise.reject(new Error('notifier unavailable'));
    this.placed.push(order);
    return Promise.resolve();
  }

  alert(text: string): Promise<void> {
    if (this.failing) return Promise.reject(new Error('notifier unavailable'));
    this.alerts.push(text);
    return Promise.resolve();
  }
}

export class MemoryCaptcha implements Captcha {
  constructor(private readonly passes = true) {}

  verify(token: string): Promise<boolean> {
    return Promise.resolve(this.passes && token !== '');
  }
}
