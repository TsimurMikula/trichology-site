import { describe, expect, it } from 'vitest';
import { fill, placeholdersIn, textVars } from './text';
import type { Delivery } from './schema';

const delivery: Delivery = {
  carrier: 'Белпочта',
  price: 5,
  freeFrom: 150,
  handlingDays: 1,
  daysMin: 2,
  daysMax: 4,
  returns: { days: 14 },
};

describe('fill', () => {
  const vars = textVars(delivery);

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

describe('placeholdersIn', () => {
  it('находит все подстановки', () => {
    expect(placeholdersIn('a {x.y} b {z}')).toEqual(['x.y', 'z']);
  });
});
