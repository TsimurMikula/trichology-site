import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { courseMonths, formatPrice, forUnits, packView, pickPack } from '../../../domain/pricing';
import type { Product } from '../../../domain/schema';
import { onOrderNote } from '../../../domain/delivery';
import { Content } from '../core/content';
import { Photo } from './photo';

/** Товар карточкой (главная, каталог, подборки, совет подбора): фото, бренд, название, для чего, метка «тип · объём», цена штуки и курса, «Подробнее»; фото, название и кнопка ведут на карточку. */
@Component({
  selector: 'app-product-card',
  imports: [Photo, RouterLink],
  // Фото — тоже ссылка на карточку (люди жмут на картинку); для экранного диктора и Tab — дубль, скрыт
  template: `@if (product().images[0]; as photo) {
      <a class="photo" [routerLink]="link()" tabindex="-1" aria-hidden="true">
        <app-photo [src]="photo.src" [alt]="photo.alt" [sizes]="sizes" />
      </a>
    }
    <div class="in">
      <p class="brand">{{ product().brand }}</p>
      <h3>
        <a [routerLink]="link()">{{ product().name }}</a>
      </h3>
      <p class="for">{{ product().purpose }}</p>
      @if (product().tag; as tag) {
        <p class="tag">{{ tag }}</p>
      }
      @if (product().pregnancySafe) {
        <p class="safe">{{ safeLabel }}</p>
      }
      @if (product().inStock) {
        <p class="price">
          {{ price() }} <small>{{ unit() }}</small>
        </p>
        @if (course(); as text) {
          <p class="course">{{ text }}</p>
        }
        @if (product().onOrder) {
          <p class="course">Под заказ: {{ onOrderNote }}</p>
        }
      } @else {
        <p class="out">Сейчас нет в наличии</p>
      }
      <a
        class="button outline"
        [routerLink]="link()"
        [attr.aria-label]="'Подробнее: ' + product().name"
        >Подробнее</a
      >
    </div>`,
})
export class ProductCard {
  readonly product = input.required<Product>();

  /** «Можно при беременности и ГВ — по инструкции» (site.json, N58). */
  protected readonly safeLabel = inject(Content).site.pregnancySafeLabel;
  /** «отправим через 1–2 дня» — у товара под заказ (N94). */
  protected readonly onOrderNote = onOrderNote(inject(Content).delivery);
  protected readonly sizes = '(min-width: 900px) 352px, 50vw';
  protected readonly link = computed(() => ['/tovar', this.product().slug]);
  protected readonly price = computed(() =>
    formatPrice(packView(this.product(), pickPack(this.product(), 1)).price),
  );
  /** Одно правило для всех товаров (N61): цена — всегда «за 1 флакон / упаковку». */
  protected readonly unit = computed(() => forUnits(1, this.product()));
  /** «курс 3 мес. — 270 BYN» по первой фасовке-курсу (больше 1 шт.) со сроком с упаковки; иначе строки нет (N61, N105). */
  protected readonly course = computed(() => {
    const product = this.product();
    const pack = product.packs.find((p) => p.units > 1);
    if (!pack) return null;
    const course = packView(product, pack);
    return course.courseDays !== null
      ? `курс ${String(courseMonths(course.courseDays))} мес. — ${formatPrice(course.price)}`
      : null;
  });
}
