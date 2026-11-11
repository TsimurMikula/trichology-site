import { Injectable } from '@angular/core';
import { fill, textVars } from '../../../domain/text';
import { delivery, site } from './site-data';

/** Настройки магазина (site.json, delivery.json) и подстановки в тексты. Товары — в `Catalog`. */
@Injectable({ providedIn: 'root' })
export class Content {
  readonly site = site;
  readonly delivery = delivery;
  private readonly vars = textVars(delivery);

  section(id: string) {
    return site.sections.find((s) => s.id === id);
  }

  /** Подставляет числа из настроек: «Доставка {delivery.price} BYN». */
  text(template: string): string {
    return fill(template, this.vars);
  }
}
