import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { pickPack } from '../../../../domain/pricing';
import type { BlockOf, Product } from '../../../../domain/schema';
import { Draft } from '../../core/draft';
import { BuyBox } from '../buy-box';
import { Photo } from '../photo';

/**
 * Первый экран витрины: фото, заголовок и тот же блок покупки, что на карточке (N60): выбор фасовки,
 * экономия, подарок, «Заказать» (ссылка — работает и без скриптов).
 */
@Component({
  selector: 'app-hero-block',
  imports: [BuyBox, Photo, RouterLink],
  templateUrl: './hero.html',
})
export class HeroBlock {
  readonly block = input.required<BlockOf<'hero'>>();
  readonly product = input.required<Product>();
  /** Фасовка из `?kol=` (реклама); null — по умолчанию. */
  readonly kol = input<number | null>(null);
  /** Витрина — «вход» заказа: «Добавить ещё товар» вернёт сюда. */
  readonly entry = input.required<string>();

  private readonly draft = inject(Draft);
  private readonly router = inject(Router);

  /** Выбранная фасовка: из `?kol=`, пока покупатель не выбрал сам. */
  protected readonly selected = linkedSignal(() =>
    this.product().packs.indexOf(pickPack(this.product(), this.kol())),
  );
  protected readonly visible = computed(() => this.product().visible);

  /** Как на карточке: товар — в черновик с витриной как «входом», переход без перезагрузки. */
  protected order(event: MouseEvent): void {
    const pack = this.product().packs[this.selected()];
    if (!pack) return;
    event.preventDefault();
    this.draft.add({ productId: this.product().id, units: pack.units }, this.entry());
    void this.router.navigate(['/zakaz']);
  }
}
