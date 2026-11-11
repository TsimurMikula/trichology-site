import { describe, expect, it } from 'vitest';
import { formatPerDay, formatPrice, packView, plural, unitsLabel } from './pricing';
import type { Product } from './schema';

const product = (patch: Partial<Product> = {}): Product => ({
  id: 'lotion-x-100',
  slug: 'losyon-x',
  kind: 'single',
  section: 'vypadenie',
  type: 'lotion',
  name: 'Лосьон',
  brand: 'Бренд',
  purpose: 'Для проверки',
  visible: true,
  inStock: true,
  price: 95,
  unitNames: ['флакон', 'флакона', 'флаконов'],
  daysPerUnit: 28,
  packs: [{ units: 1 }, { units: 3, price: 270, default: true }, { units: 6, price: 510 }],
  components: [],
  similar: [],
  excludeIf: {},
  sections: [],
  faq: [],
  images: [{ src: 'x', alt: 'x' }],
  seo: { title: 't', description: 'd' },
  ...patch,
});

describe('plural', () => {
  it.each([
    [1, 'флакон'],
    [2, 'флакона'],
    [3, 'флакона'],
    [5, 'флаконов'],
    [6, 'флаконов'],
    [11, 'флаконов'],
    [21, 'флакон'],
    [22, 'флакона'],
  ])('%i → %s', (n, word) => {
    expect(plural(n, ['флакон', 'флакона', 'флаконов'])).toBe(word);
  });

  it('подпись «3 флакона»', () => {
    expect(unitsLabel(3, ['флакон', 'флакона', 'флаконов'])).toBe('3 флакона');
    expect(unitsLabel(6, ['флакон', 'флакона', 'флаконов'])).toBe('6 флаконов');
    expect(unitsLabel(1, ['флакон', 'флакона', 'флаконов'])).toBe('1 флакон');
  });
});

describe('packView', () => {
  it('фасовка без цены = штуки × цена, в копейках', () => {
    const p = product();
    expect(packView(p, p.packs[0]!).price).toBe(9500);
  });

  it('цена фасовки берётся из данных', () => {
    const p = product();
    expect(packView(p, p.packs[1]!).price).toBe(27000);
  });

  it('курс и цена в день', () => {
    const p = product();
    const view = packView(p, p.packs[1]!);
    expect(view.courseDays).toBe(84);
    expect(view.perDay).toBeCloseTo(321.43, 1);
  });

  it('daysPerUnit = null → ни курса, ни «в день»', () => {
    const p = product({ daysPerUnit: null });
    const view = packView(p, p.packs[1]!);
    expect(view.courseDays).toBeNull();
    expect(view.perDay).toBeNull();
  });

  it('цена с копейками не теряется из-за плавающей запятой', () => {
    const p = product({ price: 19.9, packs: [{ units: 3, default: true }] });
    expect(packView(p, p.packs[0]!).price).toBe(5970);
  });
});

describe('форматирование', () => {
  it('«≈ 3,2 BYN в день» — запятая и округление до десятых', () => {
    expect(formatPerDay(321.43)).toBe('≈ 3,2 BYN в день');
    expect(formatPerDay(166.67)).toBe('≈ 1,7 BYN в день');
  });

  it('целое без «,0»', () => {
    expect(formatPerDay(300)).toBe('≈ 3 BYN в день');
  });

  it('цена: целое без копеек, с копейками — две цифры', () => {
    expect(formatPrice(27000)).toBe('270 BYN');
    expect(formatPrice(9550)).toBe('95,50 BYN');
  });
});
