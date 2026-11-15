import { Component, computed, input } from '@angular/core';
import type { BlockOf, Product } from '../../../../domain/schema';
import { ProductCard } from '../product-card';

/** Товары карточками «Подробнее» — везде одинаково (N60). Скрытые не показываем — витрина не ломается, когда товар убрали из продажи. */
@Component({
  selector: 'app-products-block',
  imports: [ProductCard],
  templateUrl: './products.html',
})
export class ProductsBlock {
  readonly block = input.required<BlockOf<'products'>>();
  readonly products = input.required<readonly Product[]>();

  protected readonly shown = computed(() => this.products().filter((p) => p.visible));
}
