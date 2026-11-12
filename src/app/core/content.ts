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

  /** Чат консультанта в Telegram. */
  readonly consultantUrl = `https://t.me/${site.consultant.telegram}`;
}
