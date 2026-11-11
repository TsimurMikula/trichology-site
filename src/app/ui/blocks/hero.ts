import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatPrice, orderHref, packView, pickPack, unitsLabel } from '../../../../domain/pricing';
import type { BlockOf, Product } from '../../../../domain/schema';
import { Photo } from '../photo';

/** Первый экран витрины: заголовок, фото, цена фасовки и «Заказать» (ссылка — работает и без скриптов). */
@Component({
  selector: 'app-hero-block',
  imports: [Photo, RouterLink],
  templateUrl: './hero.html',
  styleUrl: './blocks.css',
})
export class HeroBlock {
  readonly block = input.required<BlockOf<'hero'>>();
  readonly product = input.required<Product>();
  /** Фасовка из `?kol=`; null — по умолчанию. */
  readonly kol = input<number | null>(null);

  private readonly pack = computed(() => pickPack(this.product(), this.kol()));
  protected readonly canOrder = computed(() => this.product().visible && this.product().inStock);
  protected readonly price = computed(
    () =>
      `${formatPrice(packView(this.product(), this.pack()).price)} за ${unitsLabel(this.pack().units, this.product().unitNames)}`,
  );
  protected readonly href = computed(() => orderHref(this.product().id, this.pack().units));
  protected readonly gift = computed(() => this.pack().gift);
}
