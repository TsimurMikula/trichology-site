// Вход на сайт: параметры ссылки (kol, promo, utm_*, метки кликов) и источник заказа.
// Чистые функции: время и путь страницы приходят аргументами (docs/data.md §5).
import type { Attribution } from './order';

/** Метки, которые берём из адреса; значения — как в `attributionSchema`. */
export type Marks = Pick<
  Attribution,
  'source' | 'medium' | 'campaign' | 'term' | 'content' | 'fbclid' | 'ttclid' | 'yclid'
>;
export type Cookies = Pick<Attribution, 'fbc' | 'fbp' | 'ttp'>;

export interface EntryParams {
  /** Штук в фасовке; null — не задано или неверно. */
  kol: number | null;
  /** Код в верхнем регистре; null — не задан или неверного вида. */
  promo: string | null;
  marks: Marks;
}

/** Источник заказа в браузере: что пришло из рекламы и на какую страницу. */
export interface StoredEntry {
  marks: Marks;
  promo: string | null;
  /** Страница, на которую пришёл покупатель, «/boroda». */
  entry: string;
  /** Время входа, мс. */
  at: number;
}

/** Длина пути страницы входа — общая со схемой заказа: длиннее сервер не примет. */
export const MAX_ENTRY = 200;

/** Источник живёт 30 дней. */
export const ENTRY_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const MARK_PARAMS: Readonly<Record<keyof Marks, { param: string; max: number }>> = {
  source: { param: 'utm_source', max: 100 },
  medium: { param: 'utm_medium', max: 100 },
  campaign: { param: 'utm_campaign', max: 200 },
  term: { param: 'utm_term', max: 200 },
  content: { param: 'utm_content', max: 200 },
  fbclid: { param: 'fbclid', max: 200 },
  ttclid: { param: 'ttclid', max: 200 },
  yclid: { param: 'yclid', max: 200 },
};
const MARK_KEYS = Object.keys(MARK_PARAMS) as (keyof Marks)[];

/**
 * Все параметры адреса, которые не меняют страницу (для `Clean-param` в robots.txt): `cel` и `o` — подбор (задача 06),
 * `ot` — с какой страницы начали подбор (чипы, задача 15).
 */
export const LINK_PARAMS: readonly string[] = [
  'kol',
  'promo',
  'cel',
  'o',
  'ot',
  ...MARK_KEYS.map((key) => MARK_PARAMS[key].param),
];

/**
 * Ссылка чипа подбора: готовая страница под первый ответ и откуда пришли — `/podbor/rost?ot=glavnaya`
 * (вопрос 2 сразу в HTML, N62; `?cel=` в старых ссылках тоже работает). `ot` — не `utm_*`, рекламный
 * источник не затирается (N39). Начало подбора Метрика видит по адресу просмотра.
 */
export const quizHref = (cel: string, page: string): string =>
  `/podbor/${encodeURIComponent(cel)}?ot=${page === '/' ? 'glavnaya' : page.replace(/^\//, '')}`;

const PROMO = /^[A-Z0-9]{2,20}$/;
const MAX_KOL = 99;
const COOKIE_VALUE = /^[\w.-]{1,200}$/;

/** Без управляющих знаков, пробелы по краям убраны, длина по схеме заказа. */
const clean = (value: string, max: number): string =>
  Array.from(value)
    .filter((ch) => ch.charCodeAt(0) > 0x1f && ch.charCodeAt(0) !== 0x7f)
    .join('')
    .trim()
    .slice(0, max);

/** Значение параметра адреса: первое вхождение, `+` и %XX раскрыты; битое кодирование — как есть. */
const queryParam = (search: string, name: string): string | null => {
  for (const pair of search.replace(/^\?/, '').split('&')) {
    const [key = '', ...rest] = pair.split('=');
    if (key !== name) continue;
    const raw = rest.join('=').replaceAll('+', ' ');
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
};

const promoOf = (value: string | null | undefined): string | null => {
  const code = (value ?? '').trim().toUpperCase();
  return PROMO.test(code) ? code : null;
};

/** `window.location.search` → что с ней делать. Неверное значение — как будто параметра нет. */
export const parseEntryParams = (search: string): EntryParams => {
  const kol = Number(queryParam(search, 'kol') ?? '');
  const marks: Marks = {};
  for (const key of MARK_KEYS) {
    const { param, max } = MARK_PARAMS[key];
    const value = clean(queryParam(search, param) ?? '', max);
    if (value !== '') marks[key] = value;
  }
  return {
    kol: Number.isInteger(kol) && kol >= 1 && kol <= MAX_KOL ? kol : null,
    promo: promoOf(queryParam(search, 'promo')),
    marks,
  };
};

/** Куки Meta и TikTok, которые просит рекламная система вместе с заказом. */
export const pickCookies = (cookie: string): Cookies => {
  const found: Record<string, string> = {};
  for (const part of cookie.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    found[name ?? ''] = rest.join('=');
  }
  const result: Cookies = {};
  for (const [key, name] of [
    ['fbc', '_fbc'],
    ['fbp', '_fbp'],
    ['ttp', '_ttp'],
  ] as const) {
    const value = found[name];
    if (value !== undefined && COOKIE_VALUE.test(value)) result[key] = value;
  }
  return result;
};

const hasMarks = (marks: Marks): boolean => MARK_KEYS.some((key) => marks[key] !== undefined);

/** Прочитанное из хранилища: только известные метки, живое по сроку; иначе null. */
const readStored = (raw: unknown, now: number): StoredEntry | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const { marks: rawMarks, promo, entry, at } = raw as Partial<Record<keyof StoredEntry, unknown>>;
  if (typeof at !== 'number' || now - at > ENTRY_TTL_MS) return null;
  if (typeof rawMarks !== 'object' || rawMarks === null) return null;
  const marks: Marks = {};
  for (const key of MARK_KEYS) {
    const value = (rawMarks as Record<string, unknown>)[key];
    if (typeof value === 'string' && value !== '') marks[key] = clean(value, MARK_PARAMS[key].max);
  }
  return {
    marks,
    promo: typeof promo === 'string' ? promoOf(promo) : null,
    entry: typeof entry === 'string' ? clean(entry, MAX_ENTRY) : '/',
    at,
  };
};

/**
 * Новое состояние источника: вход с `utm`, `promo` или меткой клика заменяет старый целиком
 * (последний переход); вход без них оставляет прежний, пока он не старше 30 дней.
 */
export const mergeEntry = (
  stored: unknown,
  params: EntryParams,
  ctx: { path: string; now: number },
): StoredEntry | null => {
  if (hasMarks(params.marks) || params.promo !== null) {
    return {
      marks: params.marks,
      promo: params.promo,
      entry: clean(ctx.path, MAX_ENTRY),
      at: ctx.now,
    };
  }
  return readStored(stored, ctx.now);
};
