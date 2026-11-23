// Заголовки защиты. Один источник: Worker ставит их на ответах /api/* (и на всех в тесте),
// scripts/finish-dist.mjs пишет их в dist/browser/_headers для статики.
// Только стираемый TypeScript: файл читает и Node (scripts/), и Worker.

// sha256 встроенных скриптов: Angular (подмена media у критического CSS, повтор событий) и наш в index.html.
// Меняется вместе с Angular — finish-dist.mjs роняет сборку, если хеша нет в списке.
export const INLINE_SCRIPT_HASHES: readonly string[] = [
  "'sha256-LMY6wYoFV9I4wWzxaq1N/dTpl4iurQktw706UCHK3vM='",
  // src/index.html: прячет вопрос 1 подбора при ?cel= / ?o=, пока не загрузился скрипт (п. 7а.2, 7б.1, N62)
  "'sha256-+PP5r1FmHj9S3dm4WSgQ5JtltWFp3j+XacEgGd/H9HA='",
  // Повтор событий Angular (withEventReplay, N62): перехватчик нажатий до запуска скрипта и его запуск —
  // со списком событий страницы (новое событие в шаблоне, напр. input, даст новый хеш — сборка подскажет)
  "'sha256-VM2mZqyEQZoLzoTrp5EigFvzQ0+f1wSeBuoOn95WHCg='",
  "'sha256-8sGKvDKC8crv9OBcqEMvqrNDWlm1/80h7NJpJzqOnLI='", // ["click"]
  "'sha256-eQxHdQTdVILkU0WaUq2agawcCeDRA33R2ar3RRl7nqw='", // ["click","change"]
  // ["click","pointerdown","keydown","change"] + ["blur"] — /tovary: рамка фокуса у порядка (N120)
  "'sha256-plgIdcMpep81GIrdSF+fLAJPkspfdhZL1uX3OZwIy38='",
  // /otzyv: форма отзыва — click, input, change (тикет 11)
  "'sha256-+yKH9IUgaI2JBmVf820Sy1YffXi/Pn7CVaEb+IFFkC0='",
];

const SCRIPT_SRC = [
  "'self'",
  ...INLINE_SCRIPT_HASHES,
  'https://mc.yandex.ru', // Метрика
  'https://mc.yandex.by',
  'https://connect.facebook.net', // Meta
  'https://analytics.tiktok.com', // TikTok
  'https://www.googletagmanager.com', // Google (GA4, Ads)
  'https://challenges.cloudflare.com', // Turnstile
];

// Google: теги GA4 и Google Ads. Список по документации Google — сверить с реальным тегом в задаче 09 (консоль браузера без нарушений CSP).
const GOOGLE_IMG =
  'https://www.google.com https://googleads.g.doubleclick.net https://*.google-analytics.com https://*.googletagmanager.com';
const GOOGLE_CONNECT =
  'https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://stats.g.doubleclick.net https://www.google.com';

const CSP = [
  "default-src 'self'",
  `script-src ${SCRIPT_SRC.join(' ')}`,
  "style-src 'self' 'unsafe-inline'", // Angular вставляет критический CSS в <style>
  `img-src 'self' data: ${GOOGLE_IMG} https://mc.yandex.ru https://mc.yandex.by https://www.facebook.com https://analytics.tiktok.com`,
  "font-src 'self'",
  `connect-src 'self' ${GOOGLE_CONNECT} https://mc.yandex.ru https://mc.yandex.by https://www.facebook.com https://analytics.tiktok.com`,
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
