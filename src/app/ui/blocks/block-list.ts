import { Component, inject, input } from '@angular/core';
import type { Block, Product } from '../../../../domain/schema';
import { Catalog } from '../../core/catalog';
import { ContactsBlock } from './contacts';
import { FaqBlock } from './faq';
import { HeroBlock } from './hero';
import { LinksBlock } from './links';
import { ProductsBlock } from './products';
import { StepsBlock } from './steps';
import { TextBlock } from './text';
import { TimelineBlock } from './timeline';
import { WhyBlock } from './why';

/**
 * Страница из блоков: общий вывод для главной и страниц из блоков. Новый вид блока — здесь одна строка.
 * Каждый блок — в обёртке: `data-tone` переопределяет цвета (блок о тонах не знает), `id` — якорь для «/#kak-zakazat».
 */
@Component({
  selector: 'app-block-list',
  imports: [
    ContactsBlock,
    FaqBlock,
    HeroBlock,
    LinksBlock,
    ProductsBlock,
    StepsBlock,
    TextBlock,
    TimelineBlock,
    WhyBlock,
  ],
  template: `@for (block of blocks(); track $index) {
    <section class="block" [attr.data-tone]="block.tone" [attr.id]="block.anchor">
      @switch (block.type) {
        @case ('hero') {
          <app-hero-block [block]="block" [product]="product(block.productId)" [kol]="kol()" />
        }
        @case ('products') {
          <app-products-block
            [block]="block"
            [products]="products(block.productIds)"
            [entry]="entry()"
          />
        }
        @case ('steps') {
          <app-steps-block [block]="block" />
        }
        @case ('timeline') {
          <app-timeline-block [block]="block" />
        }
        @case ('why') {
          <app-why-block [block]="block" />
        }
        @case ('faq') {
          <app-faq-block [block]="block" />
        }
        @case ('links') {
          <app-links-block [block]="block" />
        }
        @case ('text') {
          <app-text-block [block]="block" />
        }
        @case ('contacts') {
          <app-contacts-block [block]="block" />
        }
      }
    </section>
  }`,
  styleUrl: './block-list.css',
})
export class BlockList {
  readonly blocks = input.required<readonly Block[]>();
  /** Страница-«вход» заказа: «/», «/boroda». */
  readonly entry = input.required<string>();
  /** Фасовка из `?kol=` для первого экрана; null — по умолчанию. */
  readonly kol = input<number | null>(null);

  private readonly catalog = inject(Catalog);

  protected product(id: string): Product {
    const found = this.catalog.byId(id);
    if (!found) throw new Error(`Нет товара «${id}»`);
    return found;
  }

  protected products(ids: readonly string[]): Product[] {
    return ids.map((id) => this.product(id));
  }
}
