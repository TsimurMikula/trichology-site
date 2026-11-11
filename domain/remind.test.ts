import { describe, expect, it } from 'vitest';
import { remindAt } from './remind';

const products = [
  { id: 'lotion', daysPerUnit: 28 },
  { id: 'serum', daysPerUnit: 14 },
  { id: 'pipette', daysPerUnit: null },
];
const redeemed = new Date('2026-11-14T10:00:00Z');

describe('remindAt — когда напомнить о докупке', () => {
  it('день выкупа + дни курса − 7', () => {
    expect(remindAt([{ productId: 'lotion', units: 3 }], products, redeemed)).toEqual({
      kind: 'date',
      date: '2027-01-30', // 14.11 + 84 − 7 = 77 дней
    });
  });

  it('несколько позиций: по самому короткому курсу; позиция без daysPerUnit не мешает', () => {
    const lines = [
      { productId: 'lotion', units: 3 },
      { productId: 'serum', units: 2 },
      { productId: 'pipette', units: 1 },
    ];
    expect(remindAt(lines, products, redeemed)).toEqual({ kind: 'date', date: '2026-12-05' });
  });

  it('без daysPerUnit у всех позиций (или неизвестный товар) → вручную', () => {
    expect(remindAt([{ productId: 'pipette', units: 1 }], products, redeemed)).toEqual({
      kind: 'manual',
    });
    expect(remindAt([{ productId: 'gone', units: 1 }], products, redeemed)).toEqual({
      kind: 'manual',
    });
  });

  it('курс короче недели → в день выкупа, не раньше', () => {
    expect(remindAt([{ productId: 'serum', units: 0 }], products, redeemed)).toEqual({
      kind: 'manual',
    });
    expect(
      remindAt([{ productId: 'x', units: 1 }], [{ id: 'x', daysPerUnit: 5 }], redeemed),
    ).toEqual({ kind: 'date', date: '2026-11-14' });
  });

  it('день считается по Минску (UTC+3)', () => {
    const late = new Date('2026-11-14T22:00:00Z'); // в Минске уже 15.11
    expect(remindAt([{ productId: 'x', units: 1 }], [{ id: 'x', daysPerUnit: 10 }], late)).toEqual({
      kind: 'date',
      date: '2026-11-18',
    });
  });
});
