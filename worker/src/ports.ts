// Швы сервера (server.md §6): логика заказа знает только эти интерфейсы.
// Адаптеры: D1 / память, Telegram / память, Turnstile / память — собираются в index.ts.
import type { Attribution } from '../../domain/order';
import type { AppliedPromo, PricedLine } from '../../domain/pricing';
import type { ImageType, ReviewRequest } from '../../domain/review';

export type OrderStatus = 'new' | 'confirmed' | 'sent' | 'redeemed' | 'refused' | 'cancelled';

/** Статусы, которые ставятся кнопкой («new» — начальный, кнопки у него нет). */
export type ButtonStatus = Exclude<OrderStatus, 'new'>;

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

/** Заказ из базы с номером. */
export interface SavedOrder extends NewOrder {
  number: string;
}

export interface PlacedOrder extends NewOrder {
  /** «1001» из базы или «T143205», если база недоступна. */
  number: string;
  /** false — база не записала, заказ есть только в Telegram. */
  stored: boolean;
  /** Сколько раз этот телефон отказывался от посылки. */
  refusals: number;
  /** true — досылка по расписанию: сразу сообщение не ушло. */
  delayed?: boolean;
}

export interface OrderStorage {
  /** Повтор `clientOrderId` не создаёт второй заказ: тот же номер, `created: false`. */
  save(order: NewOrder): Promise<{ number: string; created: boolean }>;
  recentCountByIp(ipHash: string, since: Date): Promise<number>;
  refusalsByPhone(phone: string): Promise<number>;
  /** Заказ по номеру из сообщения; null — в базе его нет (например, «T143205»). */
  find(number: string): Promise<StoredOrder | null>;
  /** Сохранённые заказы, не дошедшие до чата и созданные раньше `before`; старые — первыми. */
  unnotified(before: Date, limit: number): Promise<SavedOrder[]>;
  /** Сообщение о заказе дошло до чата. */
  markNotified(number: string, at: Date): Promise<void>;
  /** Меняет статус, ставит время статуса и дату напоминания (null — снять). */
  setStatus(number: string, status: ButtonStatus, at: Date, remindAt: string | null): Promise<void>;
}

/** Что нужно знать о сохранённом заказе, чтобы сменить статус. */
export interface StoredOrder {
  status: OrderStatus;
  remindRefill: boolean;
  lines: { productId: string; units: number }[];
}

export interface MessageEntity {
  type: string;
  offset: number;
  length: number;
  [key: string]: unknown;
}

/** Правка сообщения о заказе после нажатия кнопки. */
export interface StatusEdit {
  chatId: string;
  messageId: number;
  /** Текст сообщения как вернул Telegram (без разметки) и его разметка. */
  text: string;
  entities: readonly MessageEntity[];
  /** Кнопки сообщения возвращаем как были, иначе Telegram их уберёт. */
  replyMarkup: unknown;
  /** Новая строка статуса, например «✅ Выкуплен 14.11». */
  statusLine: string;
}

export interface ReviewPhoto {
  type: ImageType;
  bytes: Uint8Array;
}

/** Что известно о покупателе, написавшем отзыв: заказ найден в базе или только телефон. */
export type ReviewCheck =
  | {
      kind: 'order';
      number: string;
      found: boolean;
      status: OrderStatus | null;
      boughtThis: boolean;
    }
  | { kind: 'phone'; phone: string };

/** Отзыв, принятый сайтом: уходит другу в Telegram вместе с фото (тикет 11). */
export interface ReceivedReview {
  review: ReviewRequest;
  productName: string;
  photos: ReviewPhoto[];
  receivedAt: Date;
  check: ReviewCheck;
}

export interface Notifier {
  orderPlaced(order: PlacedOrder): Promise<void>;
  reviewReceived(review: ReceivedReview): Promise<void>;
  alert(text: string): Promise<void>;
  statusChanged(edit: StatusEdit): Promise<void>;
  /** Ответ на нажатие кнопки: всплывающая подсказка у нажавшего. */
  answerCallback(callbackId: string, text: string): Promise<void>;
}

export interface Captcha {
  verify(token: string, ip: string | null): Promise<boolean>;
}
