import {
  Component,
  type ElementRef,
  afterNextRender,
  input,
  model,
  viewChildren,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatPrice, packView, pickPack } from '../../../domain/pricing';
import type { Product } from '../../../domain/schema';
import { Photo } from './photo';

/** Товар «Применяют вместе»: фасовка по умолчанию, цена в копейках и строкой. */
export interface Addon {
  product: Product;
  units: number;
  price: number;
  priceText: string;
}

/** `kol` — сколько штук (на карточке — 1: курс выбирают на карточке самого товара); нет — фасовка по умолчанию. */
export const toAddon = (product: Product, kol: number | null = null): Addon => {
  const pack = pickPack(product, kol);
  const { price } = packView(product, pack);
  return { product, units: pack.units, price, priceText: formatPrice(price) };
};

/** Сумма отмеченных, копейки: блок покупки добавляет её к доставке и сумме панели. */
export const addonsTotal = (items: readonly Addon[], on: readonly boolean[]): number =>
  items.reduce((sum, a, i) => sum + (on[i] === true ? a.price : 0), 0);

/** Отмеченные — строками заказа. */
export const addonLines = (
  items: readonly Addon[],
  on: readonly boolean[],
): { productId: string; units: number }[] =>
  items.flatMap((a, i) => (on[i] === true ? [{ productId: a.product.id, units: a.units }] : []));

/**
 * «Применяют вместе» галочками внутри блока покупки (итог подбора, карточка товара, N58):
 * отмеченное уходит в заказ вместе с основным товаром. «Подробнее» — на карточку этого товара.
 */
@Component({
  selector: 'app-addons',
  imports: [Photo, RouterLink],
  template: `<h2 class="addons-title">{{ title() }}</h2>
    @for (addon of items(); track addon.product.id; let i = $index) {
      <div class="addon">
        <label>
          <input #box type="checkbox" [checked]="on()[i]" (change)="set(i, box.checked)" />
          @if (addon.product.images[0]; as photo) {
            <app-photo class="addon-photo" [src]="photo.src" alt="" sizes="4.5rem" />
          }
          <span class="addon-text">
            <b>{{ addon.product.name }}</b>
            <small>{{ addon.product.purpose }}</small>
          </span>
          <b class="addon-price">+{{ addon.priceText }}</b>
        </label>
        @if (links()) {
          <a class="action addon-more" [routerLink]="['/tovar', addon.product.slug]"
            >Подробнее о товаре</a
          >
        }
      </div>
    }`,
})
export class Addons {
  readonly items = input.required<readonly Addon[]>();
  readonly title = input('Применяют вместе');
  /** Ссылка «Подробнее о товаре» под строкой. */
  readonly links = input(false);
  readonly on = model.required<boolean[]>();

  private readonly boxes = viewChildren<ElementRef<HTMLInputElement>>('box');

  constructor() {
    // Галочку могли поставить в готовом HTML до запуска скрипта: берём то, что видит покупатель
    afterNextRender(() => {
      const seen = this.boxes().map((box) => box.nativeElement.checked);
      if (seen.some((x, i) => x !== this.on()[i])) this.on.set(seen);
    });
  }

  /** Значение из самой галочки, а не «переключить»: повтор события после загрузки скрипта не снимет её обратно. */
  protected set(i: number, checked: boolean): void {
    this.on.update((on) => on.map((x, j) => (j === i ? checked : x)));
  }
}
