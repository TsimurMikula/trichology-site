import { plural } from './pricing';
import type { Delivery } from './schema';
import { DAY_MS, MINSK_OFFSET_MS } from './time';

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

type Timing = Pick<Delivery, 'handlingDays' | 'onOrderDaysMax' | 'daysMin' | 'daysMax'>;

/**
 * Окно доставки: сегодня (Минск) + дни на отправку + daysMin…daysMax, без воскресений.
 * Под заказ (`onOrder`) отправим позже — через handlingDays…onOrderDaysMax дней.
 */
export const deliveryWindow = (now: Date, d: Timing, onOrder = false): DeliveryWindow => {
  const minsk = now.getTime() + MINSK_OFFSET_MS;
  const lastHandling = onOrder ? d.onOrderDaysMax : d.handlingDays;
  return {
    from: dayMonth(addDays(minsk, d.handlingDays + d.daysMin)),
    to: dayMonth(addDays(minsk, lastHandling + d.daysMax)),
  };
};

/** «отправим через 1–2 дня» — у товара под заказ (N94). */
export const onOrderNote = ({
  handlingDays,
  onOrderDaysMax,
}: Pick<Delivery, 'handlingDays' | 'onOrderDaysMax'>): string => {
  const range =
    handlingDays === onOrderDaysMax
      ? String(onOrderDaysMax)
      : `${String(handlingDays)}–${String(onOrderDaysMax)}`;
  return `отправим через ${range} ${plural(onOrderDaysMax, ['день', 'дня', 'дней'])}`;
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

/** Срок доставки словами: «2–4 дня». В HTML до показа — точные даты считает браузер. */
export const deliveryDays = ({ daysMin, daysMax }: Pick<Delivery, 'daysMin' | 'daysMax'>): string =>
  `${String(daysMin)}–${String(daysMax)} ${plural(daysMax, ['день', 'дня', 'дней'])}`;

/** «13–15 ноября», «27 ноября – 2 декабря». */
export const formatDeliveryWindow = ({ from, to }: DeliveryWindow): string => {
  if (from.month === to.month) {
    const days = from.day === to.day ? String(from.day) : `${String(from.day)}–${String(to.day)}`;
    return `${days} ${monthName(from.month)}`;
  }
  return `${String(from.day)} ${monthName(from.month)} – ${String(to.day)} ${monthName(to.month)}`;
};
