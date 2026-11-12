import { describe, expect, it } from 'vitest';
import { contrastRatio, parseTokens, resolveColor } from './contrast';

describe('contrastRatio', () => {
  it('чёрный на белом — 21', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
  });
  it('одинаковые цвета — 1', () => {
    expect(contrastRatio('#2c5545', '#2c5545')).toBeCloseTo(1, 5);
  });
  it('порядок цветов не важен', () => {
    expect(contrastRatio('#fff', '#2c5545')).toBeCloseTo(contrastRatio('#2c5545', '#fff'), 5);
  });
  it('короткая запись #fff равна полной', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 1);
  });
  it('известная пара: #767676 на белом ≈ 4,54', () => {
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });
  it('не цвет — ошибка', () => {
    expect(() => contrastRatio('red', '#fff')).toThrow();
  });
});

describe('parseTokens', () => {
  const css = `
    /* комментарий --x: #000; */
    :root {
      --a: #FFF;
      --b: var(--a);
      --c: var(--b);
      --size: 1rem;
    }`;
  it('читает переменные, комментарии пропускает', () => {
    const tokens = parseTokens(css);
    expect(tokens.get('--a')).toBe('#FFF');
    expect(tokens.has('--x')).toBe(false);
  });
  it('resolveColor идёт по цепочке var()', () => {
    expect(resolveColor(parseTokens(css), '--c')).toBe('#ffffff');
  });
  it('resolveColor: неизвестный токен или не цвет — ошибка', () => {
    const tokens = parseTokens(css);
    expect(() => resolveColor(tokens, '--nope')).toThrow();
    expect(() => resolveColor(tokens, '--size')).toThrow();
  });
  it('цикл var() — ошибка, а не зависание', () => {
    expect(() => resolveColor(parseTokens(':root{--a:var(--b);--b:var(--a)}'), '--a')).toThrow();
  });
});
