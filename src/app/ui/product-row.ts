import { Component, afterNextRender, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  formatPrice,
  orderHref,
  orderable,
  packView,
  pickPack,
  unitsLabel,
} from '../../../domain/pricing';
import type { Product } from '../../../domain/schema';
import { Analytics } from '../core/analytics';
import { Draft } from '../core/draft';

/** Товар в списке: название, для чего, цена штуки, «В заказ» (1 шт.). Скрытые в списки не попадают. */
@Component({
  selector: 'app-product-row',
  imports: [RouterLink],
  templateUrl: './product-row.html',
  styleUrl: './product-row.css',
})
export class ProductRow {
  readonly product = input.required<Product>();
  /** Страница, с которой положили товар, — «вход» заказа, если покупатель пришёл без меток. */
  readonly entry = input.required<string>();

  private readonly draft = inject(Draft);
  private readonly analytics = inject(Analytics);

  private readonly pack = computed(() => pickPack(this.product(), 1));
  protected readonly price = computed(() =>
    formatPrice(packView(this.product(), this.pack()).price),
  );
  protected readonly unit = computed(() => unitsLabel(this.pack().units, this.product().unitNames));
  protected readonly canOrder = computed(() =>
    orderable({ productId: this.product().id, units: this.pack().units }, [this.product()]),
  );
  protected readonly href = computed(() => orderHref(this.product().id, this.pack().units));
  protected readonly inOrder = computed(() =>
    this.draft.lines().some((line) => line.productId === this.product().id),
  );

  constructor() {
    afterNextRender(() => {
      this.draft.load();
    });
  }

  protected add(event: MouseEvent): void {
    event.preventDefault();
    const line = { productId: this.product().id, units: this.pack().units };
    this.analytics.track('add_to_order', line);
    this.draft.put(line, this.entry());
  }
}
