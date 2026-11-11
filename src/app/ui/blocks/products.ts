import { Component, computed, input } from '@angular/core';
import type { BlockOf, Product } from '../../../../domain/schema';
import { ProductRow } from '../product-row';

/** Список товаров. Скрытые не показываем — витрина не ломается, когда товар убрали из продажи. */
@Component({
  selector: 'app-products-block',
  imports: [ProductRow],
  templateUrl: './products.html',
  styleUrl: './blocks.css',
})
export class ProductsBlock {
  readonly block = input.required<BlockOf<'products'>>();
  readonly products = input.required<readonly Product[]>();
  /** Страница витрины: «вход» заказа. */
  readonly entry = input.required<string>();

  protected readonly shown = computed(() => this.products().filter((p) => p.visible));
}
