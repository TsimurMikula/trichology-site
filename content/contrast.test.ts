import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseTokens, resolveColor } from '../domain/contrast.ts';

const tokens = parseTokens(readFileSync('src/styles/tokens.css', 'utf8'));
const color = (name: string): string => resolveColor(tokens, name);

// Текст × фон, на которых он реально стоит (блоки с тоном — block-list.css).
const TEXT_PAIRS: [text: string, background: string][] = [
  ['--ink', '--bg'],
  ['--ink', '--surface'],
  ['--ink', '--soft'],
  ['--ink', '--tint'],
  ['--muted', '--bg'],
  ['--muted', '--surface'],
  ['--muted', '--soft'],
  ['--muted', '--tint'],
  ['--primary', '--bg'], // ссылки
  ['--primary', '--surface'],
  ['--primary', '--soft'],
  ['--on-primary', '--primary'], // главная кнопка
  ['--on-dark', '--dark'], // тёмный тон
  ['--on-dark-muted', '--dark'],
  ['--soft', '--ink'], // подвал: текст и ссылки
  ['--on-dark', '--ink'], // подвал: заголовки, логотип
  ['--honey', '--bg'],
  ['--honey', '--surface'],
  ['--honey', '--soft'],
  ['--honey', '--tint'],
];

describe('контраст токенов в настоящем tokens.css', () => {
  it.each(TEXT_PAIRS)('%s на %s ≥ 4,5', (text, background) => {
    expect(contrastRatio(color(text), color(background))).toBeGreaterThanOrEqual(4.5);
  });

  it('все цветовые токены разбираются (нет опечаток в var())', () => {
    for (const [name, value] of tokens) {
      if (/^#|^var\(--/.test(value)) expect(() => color(name)).not.toThrow();
    }
  });

  it('тёмный тон берётся из --primary, без нового цвета (N50)', () => {
    expect(color('--dark')).toBe(color('--primary'));
  });

  it('ширины 1120 и 640', () => {
    expect(tokens.get('--wide-width')).toBe('70rem');
    expect(tokens.get('--content-width')).toBe('40rem');
  });
});
