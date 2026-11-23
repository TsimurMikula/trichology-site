// Адаптеры «в памяти»: тесты и локальный запуск без базы и Telegram.
import type {
  Captcha,
  NewOrder,
  Notifier,
  ButtonStatus,
  OrderStatus,
  OrderStorage,
  PlacedOrder,
  ReceivedReview,
  SavedOrder,
  StatusEdit,
  StoredOrder,
} from '../ports';

const FIRST_NUMBER = 1001;

export class MemoryStorage implements OrderStorage {
  readonly orders: (NewOrder & {
    number: string;
    status: OrderStatus;
    statusAt?: Date;
    remindAt?: string | null;
    notifiedAt?: Date;
  })[] = [];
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

  find(number: string): Promise<StoredOrder | null> {
    this.check();
    const order = this.orders.find((o) => o.number === number);
    return Promise.resolve(
      order
        ? {
            status: order.status,
            remindRefill: order.remindRefill,
            lines: order.lines.map(({ productId, units }) => ({ productId, units })),
          }
        : null,
    );
  }

  unnotified(before: Date, limit: number): Promise<SavedOrder[]> {
    this.check();
    return Promise.resolve(
      this.orders
        .filter((o) => o.notifiedAt === undefined && o.createdAt < before)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .slice(0, limit)
        .map(
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          ({ status, statusAt, remindAt, notifiedAt, ...order }) => order,
        ),
    );
  }

  markNotified(number: string, at: Date): Promise<void> {
    this.check();
    const order = this.orders.find((o) => o.number === number);
    if (order) order.notifiedAt = at;
    return Promise.resolve();
  }

  setStatus(
    number: string,
    status: ButtonStatus,
    at: Date,
    remindAt: string | null,
  ): Promise<void> {
    this.check();
    const order = this.orders.find((o) => o.number === number);
    if (order) Object.assign(order, { status, statusAt: at, remindAt });
    return Promise.resolve();
  }
}

export class MemoryNotifier implements Notifier {
  readonly placed: PlacedOrder[] = [];
  readonly reviews: ReceivedReview[] = [];
  readonly alerts: string[] = [];
  readonly edits: StatusEdit[] = [];
  readonly answers: string[] = [];
  failing = false;

  private record<T>(list: T[], item: T): Promise<void> {
    if (this.failing) return Promise.reject(new Error('notifier unavailable'));
    list.push(item);
    return Promise.resolve();
  }

  orderPlaced(order: PlacedOrder): Promise<void> {
    return this.record(this.placed, order);
  }

  reviewReceived(review: ReceivedReview): Promise<void> {
    return this.record(this.reviews, review);
  }

  alert(text: string): Promise<void> {
    return this.record(this.alerts, text);
  }

  statusChanged(edit: StatusEdit): Promise<void> {
    return this.record(this.edits, edit);
  }

  answerCallback(_callbackId: string, text: string): Promise<void> {
    return this.record(this.answers, text);
  }
}

export class MemoryCaptcha implements Captcha {
  constructor(private readonly passes = true) {}

  verify(token: string): Promise<boolean> {
    return Promise.resolve(this.passes && token !== '');
  }
}
