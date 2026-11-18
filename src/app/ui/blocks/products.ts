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
  readonly block = input.required<BlockOf<'products'> | BlockOf<'featured'>>();
  readonly products = input.required<readonly Product[]>();
  /** Метка «Рекомендуем» на карточках: в блоке акцента она повторяла бы заголовок. */
  protected readonly mark = computed(() => this.block().type !== 'featured');
  protected readonly text = computed(() => {
    const block = this.block();
    return block.type === 'featured' ? block.text : undefined;
  });

  protected readonly shown = computed(() => this.products().filter((p) => p.visible));
}
