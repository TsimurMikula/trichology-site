import { Component, computed, inject, input, model, output } from '@angular/core';
import {
  deliveryNote,
  deliveryTotal,
  formatPerDay,
  formatPrice,
  giftLine,
  orderHref,
  packChoices,
  packView,
} from '../../../domain/pricing';
import type { Product } from '../../../domain/schema';
import { onOrderNote } from '../../../domain/delivery';
import { Content } from '../core/content';
import { deliveryWhen } from '../core/delivery-when';
import { PackSwitch } from './pack-switch';
import { PriceLine } from './price-line';
import { StickyBar } from './sticky-bar';

/**
 * Блок покупки — один на карточке, в итоге подбора и наверху витрины (N60): фасовка, цена и «≈ в день»,
 * экономия, подарок, срок, доставка, «Заказать» и липкая панель на телефоне (видна, только когда «Заказать» нет на экране).
 * Между сроком и доставкой — содержимое страницы («Применяют вместе» в подборе).
 * «Заказать» — ссылка: работает и без скриптов. Страница, которой нужно своё (черновик, подбор), слушает `ordered`
 * и вызывает `preventDefault()`; без слушателя — обычный переход по ссылке.
 */
@Component({
  selector: 'app-buy-box',
  imports: [PackSwitch, PriceLine, StickyBar],
  templateUrl: './buy-box.html',
})
export class BuyBox {
  readonly product = input.required<Product>();
  /** Номер выбранной фасовки в `product.packs`. */
  readonly selected = model.required<number>();
  /** Сумма отмеченных «Применяют вместе», копейки: входит в доставку и сумму панели. */
  readonly extra = input(0);
  readonly ordered = output<MouseEvent>();

  private readonly delivery = inject(Content).delivery;

  protected readonly options = computed(() => packChoices(this.product()));
  private readonly view = computed(() => {
    const pack = this.product().packs[this.selected()];
    if (!pack)
      throw new Error(`У товара ${this.product().id} нет фасовки ${String(this.selected())}`);
    return packView(this.product(), pack);
  });

  protected readonly available = computed(() => this.product().visible && this.product().inStock);
  /** Под заказ (N94): «Под заказ: отправим через 1–2 дня» вместо «В наличии». */
  protected readonly onOrder = computed(() => this.product().onOrder === true);
  protected readonly onOrderNote = onOrderNote(this.delivery);
  protected readonly price = computed(() => formatPrice(this.view().price));
  protected readonly perDay = computed(() => {
    const perDay = this.view().perDay;
    return perDay === null ? null : formatPerDay(perDay);
  });
  /** Зачёркнутая цена штук по отдельности и экономия; null — нет. */
  protected readonly saving = computed(() => {
    const { saving, fullPrice } = this.view();
    return saving > 0 ? { full: formatPrice(fullPrice), amount: formatPrice(saving) } : null;
  });
  /** Экономия есть хоть у одной фасовки: иначе строку не рисуем, а не держим пустое место. */
  protected readonly hasSavings = computed(() =>
    this.product().packs.some((p) => packView(this.product(), p).saving > 0),
  );
  /** Подарок выбранной фасовки или подсказка «От 3 флаконов — подарок: …»; null — подарков нет. */
  protected readonly gift = computed(() => giftLine(this.product(), this.selected()));
  private readonly goods = computed(() => this.view().price + this.extra());
  protected readonly deliveryLine = computed(() => deliveryNote(this.goods(), this.delivery));
  protected readonly total = computed(() =>
    formatPrice(this.goods() + deliveryTotal(this.goods(), this.delivery)),
  );
  protected readonly href = computed(() => orderHref(this.product().id, this.view().units));

  /** В HTML — «за 2–4 дня»; точные даты ставим после показа (пререндер замораживает время). */
  protected readonly deliveryWhen = deliveryWhen(this.delivery, { onOrder: this.onOrder });
}
