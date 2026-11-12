import { Component, computed, input } from '@angular/core';
import type { BlockOf, Product } from '../../../../domain/schema';
import { ProductCard } from '../product-card';
import { ProductRow } from '../product-row';

/** Товары списком («В заказ») или карточками (главная). Скрытые не показываем — витрина не ломается, когда товар убрали из продажи. */
@Component({
  selector: 'app-products-block',
  imports: [ProductCard, ProductRow],
  templateUrl: './products.html',
})
export class ProductsBlock {
  readonly block = input.required<BlockOf<'products'>>();
  readonly products = input.required<readonly Product[]>();
  /** Страница витрины: «вход» заказа. */
  readonly entry = input.required<string>();

  protected readonly shown = computed(() => this.products().filter((p) => p.visible));
}
