import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { splitLink } from '../../../../domain/links';
import type { Block, Product } from '../../../../domain/schema';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { ScrollRestore } from '../../core/scroll-restore';
import { ProductBrowser } from '../product-browser';
import { ContactsBlock } from './contacts';
import { FaqBlock } from './faq';
import { HeroBlock } from './hero';
import { IntroBlock } from './intro';
import { LinksBlock } from './links';
import { ProductsBlock } from './products';
import { QuizChipsBlock } from './quiz-chips';
import { StepsBlock } from './steps';
import { TextBlock } from './text';
import { TimelineBlock } from './timeline';
import { WhyBlock } from './why';

/**
 * Страница из блоков: общий вывод для главной и страниц из блоков. Новый вид блока — здесь одна строка.
 * После intro — держатель липкой кнопки, в конце — метка конца списка (CSS, без JS): на телефоне кнопка выезжает,
 * когда первый экран прокручен, и уходит у конца списка.
 * Каждый блок — в обёртке: `data-tone` переопределяет цвета (блок о тонах не знает), `id` — якорь для «/#kak-zakazat».
 */
@Component({
  selector: 'app-block-list',
  imports: [
    ContactsBlock,
    FaqBlock,
    HeroBlock,
    IntroBlock,
    LinksBlock,
    ProductBrowser,
    ProductsBlock,
    QuizChipsBlock,
    RouterLink,
    StepsBlock,
    TextBlock,
    TimelineBlock,
    WhyBlock,
  ],
  template: `@for (block of shown(); track $index) {
      <section class="block" [attr.data-tone]="block.tone" [attr.id]="block.anchor">
        @switch (block.type) {
          @case ('intro') {
            <app-intro-block [block]="block" />
          }
          @case ('quizChips') {
            <app-quiz-chips-block [block]="block" [page]="entry()" />
          }
          @case ('hero') {
            <app-hero-block
              [block]="block"
              [product]="product(block.productId)"
              [kol]="kol()"
              [entry]="entry()"
            />
          }
          @case ('products') {
            <app-products-block [block]="block" [products]="products(block.productIds)" />
          }
          @case ('featured') {
            <app-products-block [block]="block" [products]="products(featuredIds)" />
          }
          @case ('steps') {
            <app-steps-block [block]="block" />
          }
          @case ('timeline') {
            <app-timeline-block
              [block]="block"
              [courseNote]="block.productId ? product(block.productId).courseNote : undefined"
            />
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
          @case ('catalog') {
            @if (block.title; as title) {
              <h2 class="block-title">{{ title }}</h2>
            }
            <!-- Сетка и фильтры — отдельным куском, когда блок у экрана (N105) или «Назад» ведёт ниже него (N107);
                 до того — ссылка в каталог -->
            @defer (on viewport; when restoring(); prefetch on idle) {
              <app-product-browser [level]="3" />
            } @placeholder {
              <p class="catalog-wait">
                <a class="action" routerLink="/tovary">Открыть весь каталог</a>
              </p>
            }
          }
        }
      </section>
      @if (block.type === 'intro') {
        @let to = split(block.action.path);
        <!-- Дубль кнопки первого экрана: вне порядка Tab — уехавшая за край окна не получает фокус (п. 8) -->
        <div class="pin">
          <a class="button" tabindex="-1" [routerLink]="to.path" [fragment]="to.fragment">{{
            block.action.title
          }}</a>
        </div>
      }
    }
    @if (hasPin()) {
      <div class="pin-end"></div>
    }`,
  host: { '[class.has-pin]': 'hasPin()' },
})
export class BlockList {
  readonly blocks = input.required<readonly Block[]>();
  /** Страница-«вход» заказа: «/», «/boroda». */
  readonly entry = input.required<string>();
  /** Фасовка из `?kol=` для первого экрана; null — по умолчанию. */
  readonly kol = input<number | null>(null);

  private readonly catalog = inject(Catalog);
  private readonly content = inject(Content);
  /** Идёт возврат «Назад» к месту ниже отложенной сетки — рисуем её сразу (N107). */
  protected readonly restoring = inject(ScrollRestore).pending;
  protected readonly split = splitLink;
  /** Товары акцента (N107) — из `site.json → featured`, в блоке их нет. */
  protected readonly featuredIds = [...this.content.featured];
  /** Акцент выключен — блока `featured` нет совсем (и пустой обёртки с отступами тоже). */
  protected readonly shown = computed(() =>
    this.blocks().filter((b) => b.type !== 'featured' || this.featuredIds.length > 0),
  );
  /** Кнопка первого экрана прилипает к низу на телефоне — в конце списка нужно место под неё. */
  protected readonly hasPin = computed(() => this.blocks().some((b) => b.type === 'intro'));

  protected product(id: string): Product {
    const found = this.catalog.byId(id);
    if (!found) throw new Error(`Нет товара «${id}»`);
    return found;
  }

  protected products(ids: readonly string[]): Product[] {
    return ids.map((id) => this.product(id));
  }
}
