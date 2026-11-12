// Контраст текста и фона по WCAG 2: проверка токенов оформления (тест читает настоящий tokens.css).

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const VAR = /^var\(\s*(--[\w-]+)\s*\)$/;

const channels = (hex: string): [number, number, number] => {
  if (!HEX.test(hex)) throw new Error(`Не HEX-цвет: ${hex}`);
  const raw = hex.slice(1);
  const full = raw.length === 3 ? raw.replace(/./g, '$&$&') : raw;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const linear = (value: number): number => {
  const s = value / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number => {
  const [r, g, b] = channels(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
};

/** Отношение контрастности двух цветов (1–21). */
export const contrastRatio = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

/** Все `--имя: значение;` из CSS (без комментариев). Последнее объявление побеждает. */
export const parseTokens = (css: string): Map<string, string> => {
  const tokens = new Map<string, string>();
  const declaration = /(--[\w-]+)\s*:\s*([^;}]+)/g;
  for (const match of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(declaration)) {
    tokens.set(match[1] ?? '', (match[2] ?? '').trim());
  }
  return tokens;
};

/** Цвет токена в виде `#rrggbb` (малыми буквами); идёт по цепочке `var(--…)`. */
export const resolveColor = (tokens: Map<string, string>, name: string): string => {
  const seen = new Set<string>();
  let current = name;
  for (;;) {
    if (seen.has(current)) throw new Error(`Цикл в токенах: ${name}`);
    seen.add(current);
    const value = tokens.get(current);
    if (value === undefined) throw new Error(`Нет токена ${current}`);
    const ref = VAR.exec(value);
    if (ref) {
      current = ref[1] ?? '';
      continue;
    }
    if (!HEX.test(value)) throw new Error(`Токен ${current} — не цвет: ${value}`);
    const [r, g, b] = channels(value);
    return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  }
};
