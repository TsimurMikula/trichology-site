import type { Delivery } from './schema';

export type TextVars = Readonly<Record<string, string>>;

/** Числа из настроек, которые можно ставить в тексты: «{delivery.price}». */
export const textVars = (delivery: Delivery): TextVars => ({
  'delivery.price': String(delivery.price),
  'delivery.freeFrom': String(delivery.freeFrom),
  'delivery.handlingDays': String(delivery.handlingDays),
  'delivery.daysMin': String(delivery.daysMin),
  'delivery.daysMax': String(delivery.daysMax),
  'returns.days': String(delivery.returns.days),
});

/** Подстановки в шаблонах заказа (messages.json): магазин, номер, позиции, сумма, получатель. */
export const ORDER_VARS = [
  'shop',
  'number',
  'items',
  'total',
  'name',
  'phone',
  'city',
  'index',
] as const;
export type OrderVar = (typeof ORDER_VARS)[number];

const PLACEHOLDER = /\{([^{}]*)\}/g;

export const placeholdersIn = (template: string): string[] =>
  [...template.matchAll(PLACEHOLDER)].map((m) => m[1] ?? '');

/** Подставляет значения; неизвестная подстановка — ошибка (не молчаливая пустота на сайте). */
export const fill = (template: string, vars: TextVars): string =>
  template.replace(PLACEHOLDER, (_, key: string) => {
    const value = vars[key];
    if (value === undefined) throw new Error(`Неизвестная подстановка {${key}}`);
    return value;
  });
