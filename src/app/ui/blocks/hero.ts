import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { pickPack } from '../../../../domain/pricing';
import type { BlockOf, Product } from '../../../../domain/schema';
import { card } from '../../core/card-data';
import { Draft } from '../../core/draft';
import { BuyBox } from '../buy-box';
import { Photo } from '../photo';

/**
 * Первый экран витрины = верх карточки товара (N60–N61): фото, заголовок, тот же блок покупки (выбор фасовки,
 * экономия, подарок, «Заказать» — ссылка, работает и без скриптов), строки доверия и «Не уверены? Подбор».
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
  /** Строки доверия у «Заказать» — те же, что на карточке (card.json). */
  protected readonly trust = card.trust;
  /** «Не уверены?» → подбор; `ot` — витрина, откуда начали (не utm, N39). */
  protected readonly quizParams = computed(() => ({ ot: this.entry().replace(/^\//, '') }));

  /** Как на карточке: товар — в черновик с витриной как «входом», переход без перезагрузки. */
  protected order(event: MouseEvent): void {
    const pack = this.product().packs[this.selected()];
    if (!pack) return;
    event.preventDefault();
    this.draft.add({ productId: this.product().id, units: pack.units }, this.entry());
    void this.router.navigate(['/zakaz']);
  }
}
