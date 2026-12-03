import deliveryJson from '../../content/delivery.json';
import messagesJson from '../../content/messages.json';
import productsJson from '../../content/products.json';
import promosJson from '../../content/promos.json';
import siteJson from '../../content/site.json';
import type { Product, Promo } from '../../domain/schema';
import { D1Storage } from './adapters/d1';
import { MemoryCaptcha } from './adapters/memory';
import { TelegramNotifier } from './adapters/telegram';
import { TurnstileCaptcha } from './adapters/turnstile';
import { SECURITY_HEADERS } from './headers';
import { handleOrder, type OrderDeps } from './order';
import type { Notifier } from './ports';
import { health, resendUnnotified, type ResendDeps } from './resend';
import { handleReview, type ReviewDeps } from './review';
import { serveStatic } from './static';
import { handleTelegramUpdate, type TelegramDeps } from './telegram';

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  /** "1" — тестовое окружение: всем ответам добавляем noindex. */
  NOINDEX?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  /** Секрет вебхука: Telegram шлёт его в заголовке; без него кнопки не работают. */
  TELEGRAM_WEBHOOK_SECRET?: string;
  /** Через запятую: id пользователей Telegram, которым можно менять статусы. */
  TELEGRAM_ALLOWED_USER_IDS?: string;
  TURNSTILE_SECRET?: string;
  /** Соль для хеша адреса покупателя (лимит заказов). */
  IP_HASH_SALT?: string;
  /** Через запятую: адреса сайта, кроме своего (локальная разработка). */
  ALLOWED_ORIGINS?: string;
}

// Данные вшиваются при сборке — цены у сайта и сервера одной версии (ADR 0001).
// Форму проверяет validateContent в CI; здесь только тип.
const shop = {
  products: productsJson as unknown as readonly Product[],
  delivery: deliveryJson,
  promos: promosJson as Promo[],
};

/** Секретов Telegram нет (локальный запуск) — уведомление «не ушло»; заказ держится на базе. */
const notConfiguredError = (): Promise<never> =>
  Promise.reject(new Error('telegram not configured'));

const notConfigured: Notifier = {
  orderPlaced: notConfiguredError,
  reviewReceived: notConfiguredError,
  alert: notConfiguredError,
  statusChanged: notConfiguredError,
  answerCallback: notConfiguredError,
};

const log = (entry: Record<string, string | number | boolean>): void => {
  console.log(JSON.stringify(entry));
};

const notifierOf = (env: Env): Notifier =>
  env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
    ? new TelegramNotifier(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_CHAT_ID, {
        shop: siteJson.name,
        messages: messagesJson,
      })
    : notConfigured;

const list = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const telegramDeps = (env: Env): TelegramDeps => ({
  storage: new D1Storage(env.DB),
  notifier: notifierOf(env),
  products: shop.products,
  webhookSecret: env.TELEGRAM_WEBHOOK_SECRET ?? '',
  chatId: env.TELEGRAM_CHAT_ID ?? '',
  allowedUserIds: list(env.TELEGRAM_ALLOWED_USER_IDS),
  now: () => new Date(),
  log,
});

const resendDeps = (env: Env): ResendDeps => ({
  storage: new D1Storage(env.DB),
  notifier: notifierOf(env),
  now: () => new Date(),
  log,
});

const orderDeps = (env: Env): OrderDeps => ({
  storage: new D1Storage(env.DB),
  notifier: notifierOf(env),
  captcha: env.TURNSTILE_SECRET
    ? new TurnstileCaptcha(env.TURNSTILE_SECRET)
    : new MemoryCaptcha(false),
  shop,
  allowedOrigins: list(env.ALLOWED_ORIGINS),
  ipSalt: env.IP_HASH_SALT ?? 'local',
  now: () => new Date(),
  log,
});

const reviewDeps = (env: Env): ReviewDeps => ({
  storage: new D1Storage(env.DB),
  notifier: notifierOf(env),
  // Без ключа капчи (локальный запуск) отзыв не пройдёт: капча тут обязательна
  captcha: env.TURNSTILE_SECRET
    ? new TurnstileCaptcha(env.TURNSTILE_SECRET)
    : new MemoryCaptcha(false),
  products: shop.products,
  allowedOrigins: list(env.ALLOWED_ORIGINS),
  now: () => new Date(),
  log,
});

function withHeaders(response: Response, env: Env): Response {
  const result = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) result.headers.set(name, value);
  if (env.NOINDEX === '1') result.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return result;
}

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/health') return health(resendDeps(env));
  if (pathname === '/api/order') return handleOrder(request, orderDeps(env));
  if (pathname === '/api/review') return handleReview(request, reviewDeps(env));
  if (pathname === '/api/telegram') return handleTelegramUpdate(request, telegramDeps(env));
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }
  // Сюда приходят: в тесте — всё; в рабочем — главная и каталог (noindex адресам с фильтрами, N127)
  // и адреса без файла (404 без долгого кэша, N106)
  return serveStatic(request, env.ASSETS);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return withHeaders(await route(request, env), env);
  },
  // Расписание из wrangler.jsonc → triggers: досылка заказов, не дошедших до чата
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    await resendUnnotified(resendDeps(env));
  },
} satisfies ExportedHandler<Env>;
