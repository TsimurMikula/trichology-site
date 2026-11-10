// Заголовки защиты. Один источник: Worker ставит их на ответах /api/* (и на всех в тесте),
// scripts/finish-dist.mjs пишет их в dist/browser/_headers для статики.
// Только стираемый TypeScript: файл читает и Node (scripts/), и Worker.

// sha256 встроенных скриптов Angular (подмена media у критического CSS). Меняется
// вместе с Angular — finish-dist.mjs роняет сборку, если хеша нет в списке.
export const INLINE_SCRIPT_HASHES: readonly string[] = [
  "'sha256-LMY6wYoFV9I4wWzxaq1N/dTpl4iurQktw706UCHK3vM='",
];

const SCRIPT_SRC = [
  "'self'",
  ...INLINE_SCRIPT_HASHES,
  'https://mc.yandex.ru', // Метрика
  'https://mc.yandex.by',
  'https://connect.facebook.net', // Meta
  'https://analytics.tiktok.com', // TikTok
  'https://challenges.cloudflare.com', // Turnstile
];

export const CSP = [
  "default-src 'self'",
  `script-src ${SCRIPT_SRC.join(' ')}`,
  "style-src 'self' 'unsafe-inline'", // Angular вставляет критический CSS в <style>
  "img-src 'self' data: https://mc.yandex.ru https://mc.yandex.by https://www.facebook.com https://analytics.tiktok.com",
  "font-src 'self'",
  "connect-src 'self' https://mc.yandex.ru https://mc.yandex.by https://www.facebook.com https://analytics.tiktok.com",
  'frame-src https://challenges.cloudflare.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': CSP,
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};
