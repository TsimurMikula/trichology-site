import { Component, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { deliveryWindow, formatDeliveryWindow } from '../../../../domain/delivery';
import { formatPrice, plural } from '../../../../domain/pricing';
import { BrowserStorage } from '../../core/browser-storage';
import { Content } from '../../core/content';
import { Seo } from '../../core/seo';
import { LAST_ORDER_KEY } from '../../core/draft';

/** «Заказ принят» /spasibo?n=…: сумма — из sessionStorage; после обновления — номер и Telegram. */
@Component({
  selector: 'app-thanks',
  templateUrl: './thanks.html',
  styleUrl: './thanks.css',
})
export class Thanks {
  /** Номер заказа из адреса. */
  readonly n = input<string>();

  private readonly content = inject(Content);
  private readonly storage = inject(BrowserStorage);
  protected readonly site = this.content.site;
  protected readonly consultantUrl = `https://t.me/${this.site.consultant.telegram}`;

  private readonly last = signal<{ number: string; total: number } | null>(null);
  protected readonly number = computed(() => {
    const n = this.n() ?? '';
    return /^T?\d{1,10}$/.test(n) ? n : null;
  });
  protected readonly total = computed(() => {
    const last = this.last();
    return last !== null && last.number === this.number() ? formatPrice(last.total) : null;
  });

  private readonly delivery = this.content.delivery;
  protected readonly when = signal(
    `${String(this.delivery.daysMin)}–${String(this.delivery.daysMax)} ${plural(this.delivery.daysMax, ['день', 'дня', 'дней'])}`,
  );

  constructor() {
    inject(Seo).set({
      title: `Заказ принят — ${this.site.name}`,
      description: 'Заказ принят. Оплата на почте при получении.',
      path: '/spasibo',
      noindex: true,
    });
    afterNextRender(() => {
      const saved = this.storage.read('session', LAST_ORDER_KEY) as {
        number?: unknown;
        total?: unknown;
      } | null;
      if (typeof saved?.number === 'string' && typeof saved.total === 'number') {
        this.last.set({ number: saved.number, total: saved.total });
      }
      this.when.set(`обычно ${formatDeliveryWindow(deliveryWindow(new Date(), this.delivery))}`);
    });
  }
}
