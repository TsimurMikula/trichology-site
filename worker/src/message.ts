// Сообщение другу о заказе (server.md §6): разметка HTML Telegram, весь ввод покупателя экранирован.
import {
  formatAmount,
  formatPrice,
  itemsText,
  type AppliedPromo,
  type PricedLine,
} from '../../domain/pricing';
import type { Messages } from '../../domain/schema';
import { fill } from '../../domain/text';
import { MINSK_OFFSET_MS } from '../../domain/time';
import type { OrderStatus, PlacedOrder, ReceivedReview, ReviewCheck } from './ports';

interface UrlButton {
  text: string;
  url: string;
}

/** Telegram HTML: экранировать нужно только &, <, >. */
export const esc = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const lineText = (line: PricedLine): string => `${line.name} ×${String(line.units)}`;

const promoText = (promo: AppliedPromo | null): string => {
  if (promo === null) return 'Без промокода';
  const who = promo.partner === null ? '' : ` (${promo.partner})`;
  const status = {
    applied: '',
    unknown: ' — не найден, без скидки',
    inactive: ' — не действует, без скидки',
    'below-min': ' — сумма меньше минимальной, без скидки',
  }[promo.status];
  return `Промокод ${promo.code}${who}${status}`;
};

const sourceText = (a: PlacedOrder['attribution']): string => {
  const clicks = (['fbclid', 'ttclid', 'yclid'] as const).filter((key) => a[key]);
  const parts = [
    [a.source, a.medium, a.campaign, a.term, a.content].filter(Boolean).join(' / '),
    clicks.length > 0 ? `метки клика: ${clicks.join(', ')}` : '',
    a.entry ? `вход ${a.entry}` : '',
    a.quiz ? `подбор ${a.quiz}` : '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'прямой заход';
};

export const orderMessage = (
  order: PlacedOrder,
  ctx: { shop: string; messages: Messages },
): { text: string; buttons: UrlButton[] } => {
  const warnings = [
    order.captchaOk ? '' : '⚠ без проверки капчи',
    order.refusals > 0 ? `⚠ у этого телефона был отказ: ${String(order.refusals)}` : '',
    order.stored ? '' : '⚠ не сохранён в базе — запишите вручную',
    order.delayed ? '⚠ пришёл с задержкой — сайт не смог отправить сразу' : '',
  ].filter(Boolean);

  const costs = [
    order.discount > 0 ? `Скидка по промокоду — −${formatPrice(order.discount)}` : '',
    `Доставка — ${order.delivery === 0 ? 'бесплатно' : formatPrice(order.delivery)}`,
  ].filter(Boolean);

  const confirmation = fill(ctx.messages.confirmation, {
    shop: ctx.shop,
    number: order.number,
    items: itemsText(order.lines),
    total: formatAmount(order.total),
    name: order.recipient.name,
    phone: order.recipient.phone,
    city: order.office.city,
    index: order.office.index ?? '',
  });

  const text = [
    `${warnings.length > 0 ? '🟡' : '🟢'} <b>Заказ ${esc(order.number)} — ${formatPrice(order.total)} при получении</b>`,
    ...warnings,
    ...order.lines.map(
      (l) => `${esc(lineText(l))} — ${formatPrice(l.price)}${l.gift ? `  🎁 ${esc(l.gift)}` : ''}`,
    ),
    costs.join(' · '),
    '',
    `<b>${esc(order.recipient.name)}</b>, ${order.recipient.phone}`,
    esc([order.office.city, order.office.index].filter(Boolean).join(', ')),
    `${esc(promoText(order.promo))} · напомнить о докупке: ${order.remindRefill ? 'да' : 'нет'}`,
    `Источник: ${esc(sourceText(order.attribution))}`,
    '',
    'Подтверждение для покупателя (нажмите, чтобы скопировать):',
    `<code>${esc(confirmation)}</code>`,
  ].join('\n');

  // Telegram разрешает в кнопках только http(s) и tg://: «позвонить» — номер в тексте (нажимается),
  // Viber-ссылку кнопкой не передать.
  return {
    text,
    buttons: [{ text: 'Написать в Telegram', url: `https://t.me/${order.recipient.phone}` }],
  };
};

const STATUS_WORDS: Readonly<Record<OrderStatus, string>> = {
  new: 'новый',
  confirmed: 'подтверждён',
  sent: 'отправлен',
  redeemed: 'выкуплен',
  refused: 'отказ',
  cancelled: 'отменён',
};

const checkLine = (check: ReviewCheck): string => {
  if (check.kind === 'phone') return `Телефон ${check.phone} — найдите заказ в чате`;
  const { number, found, status, boughtThis } = check;
  if (!found || status === null) return `⚠ заказа ${number} в базе нет — проверьте вручную`;
  if (!boughtThis) return `⚠ заказ ${number} найден, но этого товара в нём нет`;
  return `✅ заказ ${number} найден (${STATUS_WORDS[status]}), в нём есть этот товар`;
};

/**
 * Отзыв другу: текст, чем подтверждён, и готовая строка для `content/reviews.json` — её копируют
 * как есть. Номер заказа и телефон в строку не попадают: на сайте их быть не должно.
 */
export const reviewMessage = ({
  review,
  productName,
  photos,
  receivedAt,
  check,
}: ReceivedReview): string => {
  const date = new Date(receivedAt.getTime() + MINSK_OFFSET_MS).toISOString().slice(0, 10);
  const record = {
    productId: review.productId,
    name: review.name,
    rating: review.rating,
    ...(review.weeks === null ? {} : { weeks: review.weeks }),
    text: review.text,
    date,
  };
  const stars = '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating);
  return [
    `⭐ <b>Отзыв ${stars} ${String(review.rating)}/5</b>`,
    esc(productName),
    `${esc(review.name)}${review.weeks === null ? '' : ` · пользуется ${String(review.weeks)} нед.`}`,
    '',
    esc(review.text),
    '',
    esc(checkLine(check)),
    photos.length > 0 ? `Фото: ${String(photos.length)}` : '',
    '',
    'Строка для content/reviews.json (нажмите, чтобы скопировать):',
    `<code>${esc(JSON.stringify(record))}</code>`,
  ]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n');
};
