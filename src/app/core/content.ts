import { Injectable } from '@angular/core';
import { featuredIds } from '../../../domain/featured';
import { telegramUrl, viberUrl } from '../../../domain/links';
import { fill, textVars } from '../../../domain/text';
import { delivery, site } from './site-data';

/** Настройки магазина (site.json, delivery.json) и подстановки в тексты. Товары — в `Catalog`. */
@Injectable({ providedIn: 'root' })
export class Content {
  readonly site = site;
  readonly delivery = delivery;
  /** «Оплата на почте… Доставка {delivery.price} BYN» — с подставленными числами. */
  readonly payLine = fill(site.payLine, textVars(delivery));
  /** Товары акцента (N107): пусто, когда акцент выключен (`site.json → featured.on: 0`). */
  readonly featured = featuredIds(site.featured);

  section(id: string) {
    return site.sections.find((s) => s.id === id);
  }

  /** «Вопрос по заказу»: чат магазина в Telegram. */
  readonly telegramUrl = telegramUrl(site.contacts.telegram);
  /** Чат в Viber; null — номер ещё не заполнен. */
  readonly viberUrl = viberUrl(site.contacts.viber);
}
