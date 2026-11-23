import { describe, expect, it } from 'vitest';
import { feedYml } from './feed';
import type { Product } from './schema';

const product = (over: Partial<Product>): Product =>
  ({
    id: 'a',
    slug: 'a-slug',
    type: 'lotion',
    name: 'Лосьон <5%> & Ко',
    brand: 'Бренд',
    purpose: 'Для волос',
    visible: true,
    inStock: true,
    price: 12.5,
    images: [{ src: 'a-img', alt: 'x' }],
    ...over,
  }) as Product;

const site = { name: 'Магазин', domain: 'https://shop.test' };
const now = new Date('2026-11-23T09:30:00Z');
const feed = (products: Product[]) => feedYml(site, products, now);

describe('feedYml (YML для Директа, упрощённый)', () => {
  it('корень, дата по Минску, магазин, валюта BYN', () => {
    const xml = feed([product({})]);
    expect(xml).toContain('<yml_catalog date="2026-11-23T12:30+03:00">');
    expect(xml).toContain('<name>Магазин</name>');
    expect(xml).toContain('<url>https://shop.test</url>');
    expect(xml).toContain('<currency id="BYN" rate="1"/>');
  });

  it('товар: адрес, цена, фото, бренд, категория; спецсимволы экранируются', () => {
    const xml = feed([product({})]);
    expect(xml).toContain('<offer id="a" available="true">');
    expect(xml).toContain('<url>https://shop.test/tovar/a-slug</url>');
    expect(xml).toContain('<price>12.50</price>');
    expect(xml).toContain('<currencyId>BYN</currencyId>');
    expect(xml).toContain('<picture>https://shop.test/img/a-img-1200.jpg</picture>');
    expect(xml).toContain('<vendor>Бренд</vendor>');
    expect(xml).toContain('<name>Лосьон &lt;5%&gt; &amp; Ко</name>');
    expect(xml).toMatch(/<category id="\d+">Лосьоны<\/category>/);
  });

  it('скрытый товар не попадает; нет в наличии — available="false"', () => {
    const xml = feed([
      product({ id: 'h', visible: false }),
      product({ id: 'o', slug: 'o', inStock: false }),
    ]);
    expect(xml).not.toContain('id="h"');
    expect(xml).toContain('<offer id="o" available="false">');
  });

  it('в категории — только типы, которые есть в товарах', () => {
    const xml = feed([product({ type: 'serum' })]);
    expect(xml).toContain('Сыворотки');
    expect(xml).not.toContain('Лосьоны');
  });
});
