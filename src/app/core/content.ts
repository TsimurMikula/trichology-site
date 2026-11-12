import { Injectable } from '@angular/core';
import { fill, textVars } from '../../../domain/text';
import { delivery, site } from './site-data';

/** Настройки магазина (site.json, delivery.json) и подстановки в тексты. Товары — в `Catalog`. */
@Injectable({ providedIn: 'root' })
export class Content {
  readonly site = site;
  readonly delivery = delivery;
  /** «Оплата на почте… Доставка {delivery.price} BYN» — с подставленными числами. */
  readonly payLine = fill(site.payLine, textVars(delivery));

  section(id: string) {
    return site.sections.find((s) => s.id === id);
  }

  /** «Вопрос по заказу»: чат магазина в Telegram. */
  readonly telegramUrl = `https://t.me/${site.contacts.telegram}`;
  /** Чат в Viber; null — номер ещё не заполнен. */
  readonly viberUrl = site.contacts.viber
    ? `viber://chat?number=${encodeURIComponent(site.contacts.viber)}`
    : null;
}
