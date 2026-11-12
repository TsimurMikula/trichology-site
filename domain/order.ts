// Заказ: телефон, проверка запроса. Общий для сайта (ошибки у полей) и сервера (handleOrder).
import * as v from 'valibot';
import type { Product } from './schema';
import { MAX_ENTRY } from './entry';

export type PhoneResult = { ok: true; phone: string } | { ok: false; error: string };

/** Коды РБ: мобильные 25, 29, 33, 44; городские 15–17, 21–23. */
const BY_NATIONAL = /^(?:1[5-7]|2[1-359]|33|44)\d{7}$/;

const PHONE_ERROR = 'Нужен белорусский номер: +375 и 9 цифр, например +375 29 123-45-67';

/** «+375 (29) 123-45-67», «80291234567», «291234567» → «+375291234567» (E.164). */
export const normalizePhone = (input: string): PhoneResult => {
  const plus = input.trim().startsWith('+');
  const digits = input.replace(/\D/g, '');
  let national: string | null = null;
  if (digits.length === 12 && digits.startsWith('375')) national = digits.slice(3);
  else if (!plus && digits.length === 11 && digits.startsWith('80')) national = digits.slice(2);
  else if (!plus && digits.length === 9) national = digits;
  return national !== null && BY_NATIONAL.test(national)
    ? { ok: true, phone: `+375${national}` }
    : { ok: false, error: PHONE_ERROR };
};

/** «+375291234567» → «+375 29 123-45-67». */
export const formatPhone = (e164: string): string => {
  const d = e164.slice(4);
  return `+375 ${d.slice(0, 2)} ${d.slice(2, 5)}-${d.slice(5, 7)}-${d.slice(7)}`;
};

const field = (max: number, empty: string, long: string) =>
  v.pipe(
    v.string(),
    v.transform((s) => s.trim().replace(/\s+/g, ' ')),
    v.nonEmpty(empty),
    v.maxLength(max, long),
  );

const optionalText = (max: number, long: string) =>
  v.pipe(
    v.optional(v.nullable(v.string()), null),
    v.transform((s) => (s === null || s.trim() === '' ? null : s.trim())),
    v.nullable(v.pipe(v.string(), v.maxLength(max, long))),
  );

const mark = (max: number) => v.optional(v.pipe(v.string(), v.maxLength(max)));

/** Источник заказа (последний переход); неизвестные ключи отбрасываются. */
export const attributionSchema = v.object({
  source: mark(100),
  medium: mark(100),
  campaign: mark(200),
  term: mark(200),
  content: mark(200),
  /** Метки кликов и куки рекламных систем: нужны, чтобы позже передавать заказы в рекламу с сервера. */
  fbclid: mark(200),
  ttclid: mark(200),
  yclid: mark(200),
  fbc: mark(200),
  fbp: mark(200),
  ttp: mark(200),
  /** Страница входа: «/tovar/…». */
  entry: v.optional(v.pipe(v.string(), v.maxLength(MAX_ENTRY))),
  /** Правило подбора, если пришёл из подбора. */
  quiz: v.optional(v.pipe(v.string(), v.maxLength(64))),
});

/** Запрос POST /api/order (server.md §6). Ловушка `website` проверяется раньше, в handleOrder. */
export const orderRequestSchema = v.object({
  clientOrderId: v.pipe(v.string(), v.regex(/^[A-Za-z0-9-]{8,64}$/)),
  lines: v.pipe(
    v.array(
      v.object({
        productId: v.pipe(v.string(), v.maxLength(64)),
        units: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(99)),
      }),
    ),
    v.minLength(1, 'В заказе нет товаров'),
    v.maxLength(10, 'Слишком много позиций'),
  ),
  recipient: v.object({
    name: field(80, 'Напишите имя и фамилию', 'Не длиннее 80 знаков'),
    phone: v.pipe(
      v.string(),
      v.nonEmpty('Напишите телефон'),
      v.maxLength(30, PHONE_ERROR),
      v.check((s) => normalizePhone(s).ok, PHONE_ERROR),
      v.transform((s) => {
        const result = normalizePhone(s);
        return result.ok ? result.phone : s;
      }),
    ),
  }),
  office: v.object({
    city: field(60, 'Напишите город или населённый пункт', 'Не длиннее 60 знаков'),
    index: v.pipe(
      optionalText(6, 'Индекс — 6 цифр'),
      v.nullable(v.pipe(v.string(), v.regex(/^2\d{5}$/, 'Индекс — 6 цифр, например 222201'))),
    ),
  }),
  promo: v.pipe(
    optionalText(30, 'Такого промокода нет'),
    v.transform((s) => (s === null ? null : s.toUpperCase())),
  ),
  remindRefill: v.optional(v.boolean(), false),
  // Испорченный источник (старый черновик, чужая ссылка) не должен стоить заказа — тогда пустой
  attribution: v.optional(v.fallback(attributionSchema, {}), {}),
  /** Сумма, которую видел покупатель, копейки. */
  clientTotal: v.pipe(v.number(), v.integer(), v.minValue(0)),
  captchaToken: v.optional(v.nullable(v.pipe(v.string(), v.maxLength(2048))), null),
});

export type Attribution = v.InferOutput<typeof attributionSchema>;
export type OrderRequest = v.InferOutput<typeof orderRequestSchema>;

/** Поля формы, у которых показываем ошибку; `form` — общая (не должна случаться у живого человека). */
export type OrderField = 'name' | 'phone' | 'city' | 'index' | 'promo' | 'lines' | 'form';
export type FieldErrors = Partial<Record<OrderField, string>>;

const FIELD_BY_PATH: Readonly<Record<string, OrderField>> = {
  'recipient.name': 'name',
  'recipient.phone': 'phone',
  'office.city': 'city',
  'office.index': 'index',
  promo: 'promo',
  lines: 'lines',
};

const fieldOf = (issue: v.BaseIssue<unknown>): OrderField => {
  const path = v.getDotPath(issue) ?? '';
  return FIELD_BY_PATH[path] ?? (path.startsWith('lines') ? 'lines' : 'form');
};

/** Без своего текста у проверки Valibot пишет по-английски — покупателю показываем эти. */
const FALLBACK: Partial<Record<OrderField, string>> = {
  lines: 'Такого товара или фасовки больше нет — обновите страницу',
  form: 'Не получилось отправить заказ — обновите страницу и нажмите «Заказать» ещё раз',
};

const messageOf = (issue: v.BaseIssue<unknown>, field: OrderField): string => {
  const path = v.getDotPath(issue) ?? '';
  // Свои тексты есть у полей формы и у списка позиций целиком; внутри позиций и у служебных — нет
  const own = FIELD_BY_PATH[path] !== undefined;
  return own ? issue.message : (FALLBACK[field] ?? issue.message);
};

const lineErrors = (lines: OrderRequest['lines'], products: readonly Product[]): string | null => {
  const ids = lines.map((l) => l.productId);
  if (new Set(ids).size !== ids.length) return 'Этот товар уже в заказе — обновите страницу';
  const missing = lines.some(
    (line) =>
      !products.some(
        (p) => p.id === line.productId && p.packs.some((pack) => pack.units === line.units),
      ),
  );
  return missing ? 'Такого товара или фасовки больше нет — обновите страницу' : null;
};

export type ValidateResult = { ok: true; order: OrderRequest } | { ok: false; fields: FieldErrors };

/** Проверка заказа: поля, длины, телефон (→ E.164), позиции против `products.json`. */
export const validateOrder = (input: unknown, products: readonly Product[]): ValidateResult => {
  const parsed = v.safeParse(orderRequestSchema, input);
  if (!parsed.success) {
    const fields: FieldErrors = {};
    for (const issue of parsed.issues) {
      const field = fieldOf(issue);
      fields[field] ??= messageOf(issue, field);
    }
    return { ok: false, fields };
  }
  const lines = lineErrors(parsed.output.lines, products);
  return lines === null ? { ok: true, order: parsed.output } : { ok: false, fields: { lines } };
};
