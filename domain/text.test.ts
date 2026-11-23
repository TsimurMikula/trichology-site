import { describe, expect, it } from 'vitest';
import { fill, fillTexts, placeholdersIn, textVars } from './text';
import type { Delivery } from './schema';

const delivery: Delivery = {
  carrier: 'Белпочта',
  price: 5,
  freeFrom: 150,
  nudgeWithin: 100,
  handlingDays: 1,
  daysMin: 2,
  daysMax: 4,
  returns: { days: 14 },
};

describe('fill', () => {
  const vars = textVars(delivery, 'Магазин');

  it('подставляет значение из настроек', () => {
    expect(fill('Доставка {delivery.price} BYN', vars)).toBe('Доставка 5 BYN');
  });

  it('несколько подстановок в одной строке', () => {
    expect(fill('{delivery.daysMin}–{delivery.daysMax} дня, возврат {returns.days}', vars)).toBe(
      '2–4 дня, возврат 14',
    );
  });

  it('текст без подстановок не меняется', () => {
    expect(fill('Обычный текст', vars)).toBe('Обычный текст');
  });

  it('неизвестная подстановка — ошибка с её именем', () => {
    expect(() => fill('Цена {delivery.cost}', vars)).toThrow('delivery.cost');
  });
});

describe('{shop} — название магазина (N113)', () => {
  it('подставляется из названия, переданного в textVars', () => {
    const vars = textVars(delivery, 'Новое имя');
    expect(fill('Контакты — {shop}', vars)).toBe('Контакты — Новое имя');
    expect(fillTexts({ t: ['«{shop}»'] }, vars)).toEqual({ t: ['«Новое имя»'] });
  });
});

describe('placeholdersIn', () => {
  it('находит все подстановки', () => {
    expect(placeholdersIn('a {x.y} b {z}')).toEqual(['x.y', 'z']);
  });
});

describe('fillTexts', () => {
  const vars = textVars(delivery, 'Магазин');

  it('заполняет строки во вложенных объектах и массивах, остальное не трогает', () => {
    const data = {
      title: 'Доставка {delivery.price} BYN',
      blocks: [
        { type: 'faq', items: [{ q: 'Срок?', a: '{delivery.daysMin}–{delivery.daysMax} дня' }] },
      ],
      count: 3,
      on: true,
      none: null,
    };
    expect(fillTexts(data, vars)).toEqual({
      title: 'Доставка 5 BYN',
      blocks: [{ type: 'faq', items: [{ q: 'Срок?', a: '2–4 дня' }] }],
      count: 3,
      on: true,
      none: null,
    });
  });

  it('не меняет исходные данные', () => {
    const data = { a: '{delivery.price}' };
    fillTexts(data, vars);
    expect(data.a).toBe('{delivery.price}');
  });

  it('неизвестная подстановка — ошибка', () => {
    expect(() => fillTexts({ a: ['{delivery.cost}'] }, vars)).toThrow('delivery.cost');
  });
});
