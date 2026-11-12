// Статусы заказа в Telegram: кнопки, строка статуса, правка текста (server.md §6).
import type { Reminder } from '../../domain/remind';
import { MINSK_OFFSET_MS } from '../../domain/time';
import type { MessageEntity, OrderStatus } from './ports';

/** Статусы, которые ставятся кнопкой («new» — начальный, кнопки у него нет). */
export type ButtonStatus = Exclude<OrderStatus, 'new'>;

const ACTIONS: readonly { status: ButtonStatus; button: string; mark: string }[] = [
  { status: 'confirmed', button: 'Подтверждён', mark: '✅' },
  { status: 'sent', button: 'Отправлен', mark: '📦' },
  { status: 'redeemed', button: 'Выкуплен', mark: '💰' },
  { status: 'refused', button: 'Отказ', mark: '❌' },
  { status: 'cancelled', button: 'Отменён', mark: '🚫' },
];

const MARKS = ACTIONS.map((a) => a.mark);

export const statusButtons = (number: string): { text: string; callback_data: string }[] =>
  ACTIONS.map((a) => ({ text: a.button, callback_data: `s:${number}:${a.status}` }));

export const parseCallback = (data: string): { number: string; status: ButtonStatus } | null => {
  const match = /^s:(T?\d{1,12}):([a-z]+)$/.exec(data);
  const action = ACTIONS.find((a) => a.status === match?.[2]);
  return match?.[1] && action ? { number: match[1], status: action.status } : null;
};

/** «dd.mm» из ISO-даты или момента времени по Минску. */
const dayMonth = (iso: string): string => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

export const statusLine = (status: ButtonStatus, at: Date, reminder: Reminder | null): string => {
  const action = ACTIONS.find((a) => a.status === status);
  const day = dayMonth(new Date(at.getTime() + MINSK_OFFSET_MS).toISOString());
  const base = `${action?.mark ?? ''} ${action?.button ?? status} ${day}`;
  if (reminder === null) return base;
  return `${base} · 🔔 напомнить ${reminder.kind === 'date' ? dayMonth(reminder.date) : 'вручную'}`;
};

/** Ставит строку статуса первой; прежняя строка статуса заменяется. Смещения разметки — в UTF-16, как у Telegram. */
export const withStatus = (
  text: string,
  entities: readonly MessageEntity[],
  line: string,
): { text: string; entities: MessageEntity[] } => {
  const firstEnd = text.indexOf('\n');
  const hasOld = MARKS.some((mark) => text.startsWith(`${mark} `)) && firstEnd !== -1;
  const removed = hasOld ? firstEnd + 1 : 0;
  const shift = line.length + 1 - removed;
  return {
    text: `${line}\n${text.slice(removed)}`,
    entities: entities
      .filter((e) => e.offset >= removed)
      .map((e) => ({ ...e, offset: e.offset + shift })),
  };
};
