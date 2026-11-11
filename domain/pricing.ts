import type { Pack, Product } from './schema';

/** Деньги в domain — копейки (целые): без ошибок плавающей запятой. */
export const toKopecks = (byn: number): number => Math.round(byn * 100);

export const plural = (n: number, forms: readonly [string, string, string]): string => {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return forms[0];
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return forms[1];
  return forms[2];
};

export const unitsLabel = (units: number, names: readonly [string, string, string]): string =>
  `${String(units)} ${plural(units, names)}`;

export interface PackView {
  units: number;
  /** Цена фасовки, копейки. */
  price: number;
  /** Время применения, дней; null — нет данных с упаковки. */
  courseDays: number | null;
  /** Копейки в день (дробные); null — нет данных. */
  perDay: number | null;
}

export const packView = (product: Product, pack: Pack): PackView => {
  const kopecks = toKopecks(pack.price ?? product.price * pack.units);
  const courseDays = product.daysPerUnit === null ? null : product.daysPerUnit * pack.units;
  return {
    units: pack.units,
    price: kopecks,
    courseDays,
    perDay: courseDays === null ? null : kopecks / courseDays,
  };
};

const decimal = (value: number, digits: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(digits).replace('.', ',');

/** «270 BYN», «95,50 BYN». */
export const formatPrice = (kopecks: number): string => `${decimal(kopecks / 100, 2)} BYN`;

/** «≈ 3,2 BYN в день» — до десятых, запятая. */
export const formatPerDay = (kopecksPerDay: number): string =>
  `≈ ${decimal(Math.round(kopecksPerDay / 10) / 10, 1)} BYN в день`;

/** Курс в месяцах для подписи фасовки: 84 дня → 3. */
export const courseMonths = (courseDays: number): number => Math.round(courseDays / 30);
