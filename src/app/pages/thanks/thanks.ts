import { Component, afterNextRender, computed, inject, input, signal } from '@angular/core';
import { deliveryDays } from '../../../../domain/delivery';
import { formatPrice } from '../../../../domain/pricing';
import { BrowserStorage } from '../../core/browser-storage';
import { Content } from '../../core/content';
import { deliveryWhen } from '../../core/delivery-when';
import { Seo } from '../../core/seo';
import { LAST_ORDER_KEY } from '../../core/draft';
import type { BlockOf } from '../../../../domain/schema';
import { StepsBlock } from '../../ui/blocks/steps';

/** « и 275,00 BYN» — сумма известна только в той же вкладке (sessionStorage). */
const sumText = (sum: string | null): string => (sum === null ? '' : ` и ${sum}`);

/**
 * «Заказ принят» /spasibo?n=…: сумма — из sessionStorage; после обновления — номер и Telegram.
 * Главное на странице — 3 шага до выкупа: подтвердить в Telegram → Белпочта → забрать на почте (N51–N52).
 */
@Component({
  selector: 'app-thanks',
  imports: [StepsBlock],
  templateUrl: './thanks.html',
})
export class Thanks {
  /** Номер заказа из адреса. */
  readonly n = input<string>();

  private readonly content = inject(Content);
  private readonly storage = inject(BrowserStorage);
  protected readonly site = this.content.site;
  protected readonly telegramUrl = this.content.telegramUrl;
  protected readonly viberUrl = this.content.viberUrl;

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
  protected readonly when = deliveryWhen(this.delivery, { before: '' });

  /** Первым пишет продавец — по номеру из заказа (N52); трек шлёт друг вручную, бота пока нет (N47). */
  protected readonly steps = computed((): BlockOf<'steps'> => ({
    type: 'steps',
    title: 'Что дальше',
    items: [
      {
        title: 'Подтвердите заказ в Telegram',
        text: 'Сегодня или завтра напишем на номер из заказа. Ответьте — без подтверждения не отправим.',
      },
      {
        title: 'Отправим Белпочтой',
        text: `Трек-номер пришлём туда же. Посылка без надписей, идёт ${deliveryDays(this.delivery)}.`,
      },
      {
        title: 'Заберите на почте',
        text: `Возьмите паспорт${sumText(this.total())}: оплата при получении.`,
      },
    ],
  }));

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
    });
  }
}
