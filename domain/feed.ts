// YML-фид (упрощённый: название в одном поле name) для товарных кампаний Яндекс Директа и Яндекс Товаров.
// Чистая функция: `scripts/feed.ts` пишет результат в dist/browser/feed.yml при каждой сборке.
import { imageUrl } from './images';
import { absoluteUrl } from './jsonld';
import { toKopecks } from './pricing';
import type { Product, Site } from './schema';
import { PRODUCT_TYPES } from './schema';

type ProductType = (typeof PRODUCT_TYPES)[number];

/** Категории фида = типы товара. Запись по всем типам — новый тип без названия не соберётся. */
const TYPE_TITLES: Record<ProductType, string> = {
  lotion: 'Лосьоны',
  serum: 'Сыворотки',
  ampoules: 'Ампулы',
  shampoo: 'Шампуни',
  mask: 'Маски',
  spray: 'Спреи',
  gel: 'Гели',
  cream: 'Кремы',
  device: 'Приборы',
  minoxidil: 'Миноксидил',
  roller: 'Мезороллеры',
};

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** «2026-11-23T12:30+03:00»: время по Минску (UTC+3 без перехода), как требует `date` у yml_catalog. */
const minskDate = (now: Date): string =>
  `${new Date(now.getTime() + 3 * 3_600_000).toISOString().slice(0, 16)}+03:00`;

export const feedYml = (
  site: Pick<Site, 'name' | 'domain'>,
  products: readonly Product[],
  now: Date,
): string => {
  const shown = products.filter((p) => p.visible);
  const types = PRODUCT_TYPES.filter((type) => shown.some((p) => p.type === type));
  const categoryId = (type: ProductType) => String(PRODUCT_TYPES.indexOf(type) + 1);
  const offers = shown.map((p) => {
    const image = p.images[0];
    return [
      `    <offer id="${escapeXml(p.id)}" available="${String(p.inStock)}">`,
      `      <url>${escapeXml(absoluteUrl(site, `/tovar/${p.slug}`))}</url>`,
      `      <price>${(toKopecks(p.price) / 100).toFixed(2)}</price>`,
      '      <currencyId>BYN</currencyId>',
      `      <categoryId>${categoryId(p.type)}</categoryId>`,
      ...(image
        ? [
            `      <picture>${escapeXml(absoluteUrl(site, imageUrl(image.src, 1200, 'jpg')))}</picture>`,
          ]
        : []),
      `      <vendor>${escapeXml(p.brand)}</vendor>`,
      `      <name>${escapeXml(p.name)}</name>`,
      `      <description>${escapeXml(p.purpose)}</description>`,
      '    </offer>',
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<yml_catalog date="${minskDate(now)}">`,
    '  <shop>',
    `    <name>${escapeXml(site.name)}</name>`,
    `    <company>${escapeXml(site.name)}</company>`,
    `    <url>${escapeXml(site.domain)}</url>`,
    '    <currencies><currency id="BYN" rate="1"/></currencies>',
    '    <categories>',
    ...types.map(
      (type) => `      <category id="${categoryId(type)}">${TYPE_TITLES[type]}</category>`,
    ),
    '    </categories>',
    '    <offers>',
    ...offers,
    '    </offers>',
    '  </shop>',
    '</yml_catalog>',
    '',
  ].join('\n');
};
