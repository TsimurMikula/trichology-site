import { Component, input, model } from '@angular/core';
import { courseMonths, formatPrice, packView, unitsLabel } from '../../../domain/pricing';
import type { Product } from '../../../domain/schema';

export interface PackOption {
  /** «3 флакона» */
  label: string;
  /** Подпись под названием: «курс 3 мес.», «выгоднее» или цена. */
  caption: string;
}

/** Подписи фасовок товара: «3 флакона» + «выгоднее» / «курс 3 мес.» / цена. */
export const packOptions = (product: Product): PackOption[] =>
  product.packs.map((pack) => {
    const view = packView(product, pack);
    const months = view.courseDays === null ? 0 : courseMonths(view.courseDays);
    return {
      label: unitsLabel(view.units, product.unitNames),
      caption:
        pack.badge ?? (months >= 2 ? `курс ${String(months)} мес.` : formatPrice(view.price)),
    };
  });

let nextId = 0;

/** Переключатель фасовки 1 / 3 / 6: настоящие radio, блоки одной высоты — вёрстка не прыгает. */
@Component({
  selector: 'app-pack-switch',
  templateUrl: './pack-switch.html',
  styleUrl: './pack-switch.css',
})
export class PackSwitch {
  readonly options = input.required<readonly PackOption[]>();
  readonly selected = model.required<number>();
  protected readonly name = `pack-${String(nextId++)}`;
}
