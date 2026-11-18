import type { Delivery, Pack, Product, Promo } from './schema';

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

/** «за 1 упаковку / 3 упаковки / 1 флакон»: для 1, 21… нужен винительный падеж (`unitAcc`), иначе именительный. */
export const forUnits = (
  units: number,
  product: { unitNames: readonly [string, string, string]; unitAcc?: string | undefined },
): string => {
  const [one, few, many] = product.unitNames;
  return `за ${unitsLabel(units, [product.unitAcc ?? one, few, many])}`;
};

export interface PackView {
  units: number;
  /** Цена фасовки, копейки. */
  price: number;
  /** Те же штуки по цене одной, копейки: зачёркнутая цена у курса. */
  fullPrice: number;
  /** Экономия курса против штук по отдельности, копейки; 0 — нет. */
  saving: number;
  /** Время применения, дней; null — нет данных с упаковки. */
  courseDays: number | null;
  /** Копейки в день (дробные); null — нет данных. */
  perDay: number | null;
}

export const packView = (product: Product, pack: Pack): PackView => {
  const kopecks = toKopecks(pack.price ?? product.price * pack.units);
  const fullPrice = toKopecks(product.price * pack.units);
  const courseDays = product.daysPerUnit === null ? null : product.daysPerUnit * pack.units;
  return {
    units: pack.units,
    price: kopecks,
    fullPrice,
    saving: Math.max(0, fullPrice - kopecks),
    courseDays,
    perDay: courseDays === null ? null : kopecks / courseDays,
  };
};

/** Ссылка «Заказать»: работает и до загрузки скриптов — страница заказа сама положит товар в черновик. */
export const orderHref = (productId: string, units: number): string =>
  `/zakaz?tovar=${productId}&kol=${String(units)}`;

/** Фасовка для заказа по ссылке: `?kol=` если такая есть, иначе по умолчанию (validateContent: она одна). */
export const pickPack = (product: Product, kol: number | null): Pack => {
  const pack =
    product.packs.find((p) => p.units === kol) ??
    product.packs.find((p) => p.default === true) ??
    product.packs[0];
  if (!pack) throw new Error(`У товара ${product.id} нет фасовок`);
  return pack;
};

const decimal = (value: number, digits: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(digits).replace('.', ',');

/** Сумма без валюты — для шаблонов, где «BYN» уже в тексте: «274,50». */
export const formatAmount = (kopecks: number): string => decimal(kopecks / 100, 2);

/** «270 BYN», «95,50 BYN». */
export const formatPrice = (kopecks: number): string => `${formatAmount(kopecks)} BYN`;

/** «≈ 3,2 BYN в день» — до десятых, запятая. */
export const formatPerDay = (kopecksPerDay: number): string =>
  `≈ ${decimal(Math.round(kopecksPerDay / 10) / 10, 1)} BYN в день`;

/** Курс в месяцах для подписи фасовки: 84 дня → 3. */
export const courseMonths = (courseDays: number): number => Math.round(courseDays / 30);

export interface PackChoice {
  /** «3 флакона» */
  label: string;
  /** «курс 3 мес.»; без курса (меньше 2 мес. или нет срока с упаковки) — цена фасовки. */
  caption: string;
  /** Строка под ценой: «−15 BYN» (экономия против покупки по одной) и / или «+ подарок»; null — строки нет (N105). */
  note: string | null;
}

/** Подписи фасовок для выбора — одно правило для всех товаров (п. 7б.5: не «выгоднее», а цифра). */
export const packChoices = (product: Product): PackChoice[] =>
  product.packs.map((pack) => {
    const view = packView(product, pack);
    const months = view.courseDays === null ? 0 : courseMonths(view.courseDays);
    return {
      label: unitsLabel(view.units, product.unitNames),
      caption: months >= 2 ? `курс ${String(months)} мес.` : formatPrice(view.price),
      note:
        [view.saving > 0 ? `−${formatPrice(view.saving)}` : '', pack.gift ? '+ подарок' : '']
          .filter(Boolean)
          .join(' ') || null,
    };
  });

/**
 * Строка подарка в блоке покупки: подарок выбранной фасовки (`own`) или, если его нет, подсказка о ближайшей
 * фасовке с подарком — «От 3 флаконов — подарок: …» (N105: по умолчанию 1 шт., курс заметен, но не выбран; N68, N78).
 * Подарков нет ни у одной фасовки — null.
 */
export const giftLine = (
  product: Pick<Product, 'packs' | 'unitNames'>,
  selected: number,
): { text: string; own: boolean } | null => {
  const own = product.packs[selected]?.gift;
  if (own) return { text: own, own: true };
  const next = product.packs.find((p) => p.gift !== undefined);
  return next?.gift
    ? {
        text: `От ${String(next.units)} ${product.unitNames[2]} — подарок: ${next.gift}`,
        own: false,
      }
    : null;
};

/** Позиция в запросе: товар + фасовка (штук). */
export interface OrderLine {
  productId: string;
  units: number;
}

/**
 * Позицию можно заказать: товар есть, виден, в наличии, такая фасовка есть.
 * Одно правило для черновика, страницы заказа и сервера (422). Здесь, а не в order.ts:
 * карточке товара не нужна библиотека проверки заказа.
 */
export const orderable = (line: OrderLine, products: readonly Product[]): boolean => {
  const product = products.find((p) => p.id === line.productId);
  return (
    product !== undefined &&
    product.visible &&
    product.inStock &&
    product.packs.some((pack) => pack.units === line.units)
  );
};

export interface PricedLine extends OrderLine {
  name: string;
  /** Цена фасовки, копейки. */
  price: number;
  gift: string | null;
}

export type PromoStatus = 'applied' | 'unknown' | 'inactive' | 'below-min';

export interface AppliedPromo {
  code: string;
  /** Кто привёл; null — кода нет в promos.json. */
  partner: string | null;
  status: PromoStatus;
}

/** Суммы — копейки. */
export interface OrderTotal {
  lines: PricedLine[];
  goods: number;
  discount: number;
  delivery: number;
  total: number;
  promo: AppliedPromo | null;
}

export interface Shop {
  products: readonly Product[];
  delivery: Pick<Delivery, 'price' | 'freeFrom'>;
  promos: readonly Promo[];
}

const priceLine = (line: OrderLine, products: readonly Product[]): PricedLine => {
  const product = products.find((p) => p.id === line.productId);
  const pack = product?.packs.find((p) => p.units === line.units);
  if (!product || !pack)
    throw new Error(`Нет товара или фасовки: ${line.productId} × ${String(line.units)}`);
  return {
    productId: product.id,
    name: product.name,
    units: pack.units,
    price: packView(product, pack).price,
    gift: pack.gift ?? null,
  };
};

const discountOf = (promo: Promo, goods: number): number => {
  switch (promo.discount.type) {
    case 'percent':
      return Math.round((goods * promo.discount.value) / 100);
    case 'fixed':
      return Math.min(goods, toKopecks(promo.discount.value));
    case 'none':
      return 0;
  }
};

/** Промокод: статус и скидка (копейки). Неизвестный и неактивный — без скидки, код виден другу. */
const applyPromo = (
  input: string | null,
  goods: number,
  promos: readonly Promo[],
): { promo: AppliedPromo | null; discount: number } => {
  const code = (input ?? '').trim().toUpperCase();
  if (code === '') return { promo: null, discount: 0 };
  const found = promos.find((p) => p.code === code);
  if (!found) return { promo: { code, partner: null, status: 'unknown' }, discount: 0 };
  const status: PromoStatus = !found.active
    ? 'inactive'
    : goods < toKopecks(found.minTotal)
      ? 'below-min'
      : 'applied';
  return {
    promo: { code, partner: found.partner, status },
    discount: status === 'applied' ? discountOf(found, goods) : 0,
  };
};

/**
 * Сумма заказа: фасовки, подарки, промокод, доставка (бесплатно — от суммы после скидки).
 * Одна функция для сайта и сервера (ADR 0001). Позиции уже проверены `validateOrder`.
 */
export const orderTotal = (
  order: { lines: readonly OrderLine[]; promo: string | null },
  shop: Shop,
): OrderTotal => {
  const lines = order.lines.map((line) => priceLine(line, shop.products));
  const goods = lines.reduce((sum, line) => sum + line.price, 0);
  const { promo, discount } = applyPromo(order.promo, goods, shop.promos);
  const delivery = deliveryTotal(goods - discount, shop.delivery);
  return { lines, goods, discount, delivery, total: goods - discount + delivery, promo };
};

/** Позиции одной строкой для текстов покупателю: «Лосьон ×3 + подарок: пипетка; Шампунь ×1». */
export const itemsText = (lines: readonly PricedLine[]): string =>
  lines
    .map((l) => `${l.name} ×${String(l.units)}${l.gift ? ` + подарок: ${l.gift}` : ''}`)
    .join('; ');

/** Стоимость доставки для суммы товаров, копейки. */
export const deliveryTotal = (
  goodsKopecks: number,
  d: Pick<Delivery, 'price' | 'freeFrom'>,
): number => (goodsKopecks >= toKopecks(d.freeFrom) ? 0 : toKopecks(d.price));

/** Сколько добавить до бесплатной доставки, копейки (сумма товаров после скидки); 0 — уже бесплатно. */
export const toFreeDelivery = (
  goodsKopecks: number,
  d: Pick<Delivery, 'price' | 'freeFrom'>,
): number => (deliveryTotal(goodsKopecks, d) === 0 ? 0 : toKopecks(d.freeFrom) - goodsKopecks);

/**
 * Строка у «Заказать»: «Доставка 5 BYN · до бесплатной ещё 30 BYN», когда до порога не больше `nudgeWithin` BYN;
 * дальше — «Доставка 5 BYN, от 300 BYN — бесплатно» (не давим, N61); за порогом — «Доставка бесплатно».
 */
export const deliveryNote = (
  goodsKopecks: number,
  d: Pick<Delivery, 'price' | 'freeFrom' | 'nudgeWithin'>,
): string => {
  const cost = deliveryTotal(goodsKopecks, d);
  if (cost === 0) return 'Доставка бесплатно';
  const left = toFreeDelivery(goodsKopecks, d);
  return left <= toKopecks(d.nudgeWithin)
    ? `Доставка ${formatPrice(cost)} · до бесплатной ещё ${formatPrice(left)}`
    : `Доставка ${formatPrice(cost)}, от ${formatPrice(toKopecks(d.freeFrom))} — бесплатно`;
};
