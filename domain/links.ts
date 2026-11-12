// Ссылки на страницы сайта из данных (меню, подвал, блок links): «/путь» или «/путь#якорь».

/** «/#kak-zakazat» → { path: '/', fragment: 'kak-zakazat' } — для routerLink и проверки якорей. */
export const splitLink = (href: string): { path: string; fragment: string | undefined } => {
  const [path = '', fragment] = href.split('#');
  return { path, fragment };
};

/** Шапка: полная; на карточке кнопка подбора контурная (главная там — «Заказать»); на оформлении — без меню и подбора. */
export type HeaderKind = 'full' | 'product' | 'checkout';

const CHECKOUT_PATHS: ReadonlySet<string> = new Set(['/zakaz', '/spasibo']);

/** Адрес страницы (с `?…` и `#…`) → какая шапка. */
export const headerKind = (url: string): HeaderKind => {
  const [path = ''] = url.split(/[?#]/);
  if (CHECKOUT_PATHS.has(path)) return 'checkout';
  if (path.startsWith('/tovar/')) return 'product';
  return 'full';
};

/** Чат магазина в Telegram по нику без «@». */
export const telegramUrl = (nick: string): string => `https://t.me/${nick}`;

/** Чат в Viber по номеру «+375…»; null — номер не заполнен. */
export const viberUrl = (phone: string): string | null =>
  phone ? `viber://chat?number=${encodeURIComponent(phone)}` : null;
