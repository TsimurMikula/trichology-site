import { plural, toKopecks } from './pricing';
import type { Delivery } from './schema';

const MINSK_OFFSET_MS = 3 * 60 * 60 * 1000; // UTC+3 круглый год
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DayMonth {
  /** 1–12 */
  month: number;
  day: number;
}

export interface DeliveryWindow {
  from: DayMonth;
  to: DayMonth;
}

/** Прибавляет дни, воскресенья не считаются. `start` — время Минска в UTC-полях. */
const addDays = (start: number, n: number): number => {
  let time = start;
  for (let i = 0; i < n; i++) {
    do time += DAY_MS;
    while (new Date(time).getUTCDay() === 0);
  }
  return time;
};

const dayMonth = (time: number): DayMonth => {
  const date = new Date(time);
  return { month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};

/** Окно доставки: сегодня (Минск) + дни на отправку + daysMin…daysMax, без воскресений. */
export const deliveryWindow = (
  now: Date,
  d: Pick<Delivery, 'handlingDays' | 'daysMin' | 'daysMax'>,
): DeliveryWindow => {
  const minsk = now.getTime() + MINSK_OFFSET_MS;
  return {
    from: dayMonth(addDays(minsk, d.handlingDays + d.daysMin)),
    to: dayMonth(addDays(minsk, d.handlingDays + d.daysMax)),
  };
};

const MONTHS = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
] as const;

const monthName = (month: number): string => MONTHS[month - 1] ?? '';

/** «13–15 ноября», «27 ноября – 2 декабря». */
/** Срок доставки словами: «2–4 дня». В HTML до показа — точные даты считает браузер. */
export const deliveryDays = ({ daysMin, daysMax }: Pick<Delivery, 'daysMin' | 'daysMax'>): string =>
  `${String(daysMin)}–${String(daysMax)} ${plural(daysMax, ['день', 'дня', 'дней'])}`;

export const formatDeliveryWindow = ({ from, to }: DeliveryWindow): string => {
  if (from.month === to.month) {
    const days = from.day === to.day ? String(from.day) : `${String(from.day)}–${String(to.day)}`;
    return `${days} ${monthName(from.month)}`;
  }
  return `${String(from.day)} ${monthName(from.month)} – ${String(to.day)} ${monthName(to.month)}`;
};

/** Стоимость доставки для суммы товаров, копейки. */
export const deliveryTotal = (
  goodsKopecks: number,
  d: Pick<Delivery, 'price' | 'freeFrom'>,
): number => (goodsKopecks >= toKopecks(d.freeFrom) ? 0 : toKopecks(d.price));
