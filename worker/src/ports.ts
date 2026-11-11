// Швы сервера (server.md §6): логика заказа знает только эти интерфейсы.
// Адаптеры: D1 / память, Telegram / память, Turnstile / память — собираются в index.ts.
import type { Attribution } from '../../domain/order';
import type { AppliedPromo, PricedLine } from '../../domain/pricing';

export type OrderStatus = 'new' | 'confirmed' | 'sent' | 'redeemed' | 'refused' | 'cancelled';

/** Заказ после проверки и пересчёта, до сохранения. Суммы — копейки. */
export interface NewOrder {
  clientOrderId: string;
  createdAt: Date;
  recipient: { name: string; phone: string };
  office: { city: string; index: string | null };
  lines: PricedLine[];
  goods: number;
  discount: number;
  delivery: number;
  total: number;
  promo: AppliedPromo | null;
  remindRefill: boolean;
  attribution: Attribution;
  /** Хеш адреса с солью — для лимита; сам адрес не храним. */
  ipHash: string;
  captchaOk: boolean;
}

export interface PlacedOrder extends NewOrder {
  /** «1001» из базы или «T143205», если база недоступна. */
  number: string;
  /** false — база не записала, заказ есть только в Telegram. */
  stored: boolean;
  /** Сколько раз этот телефон отказывался от посылки. */
  refusals: number;
}

export interface OrderStorage {
  /** Повтор `clientOrderId` не создаёт второй заказ: тот же номер, `created: false`. */
  save(order: NewOrder): Promise<{ number: string; created: boolean }>;
  recentCountByIp(ipHash: string, since: Date): Promise<number>;
  refusalsByPhone(phone: string): Promise<number>;
}

export interface Notifier {
  orderPlaced(order: PlacedOrder): Promise<void>;
  alert(text: string): Promise<void>;
}

export interface Captcha {
  verify(token: string, ip: string | null): Promise<boolean>;
}
