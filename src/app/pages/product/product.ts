import {
  Component,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { parseEntryParams } from '../../../../domain/entry';
import { breadcrumbJsonLd, productJsonLd } from '../../../../domain/jsonld';
import { deliveryTotal, deliveryWindow, formatDeliveryWindow } from '../../../../domain/delivery';
import { imageUrl } from '../../../../domain/images';
import {
  courseMonths,
  formatPerDay,
  formatPrice,
  orderHref,
  packView,
  plural,
  unitsLabel,
} from '../../../../domain/pricing';
import { Analytics } from '../../core/analytics';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { Draft } from '../../core/draft';
import { Seo } from '../../core/seo';
import { Crumbs } from '../../ui/crumbs';
import { PackSwitch, type PackOption } from '../../ui/pack-switch';
import { Photo } from '../../ui/photo';
import { PriceLine } from '../../ui/price-line';
import { StickyBar } from '../../ui/sticky-bar';

/** Карточка товара /tovar/<slug>. Сборка знает все товары; скрытый показывает «Сейчас нет». */
@Component({
  selector: 'app-product',
  imports: [RouterLink, Crumbs, PackSwitch, Photo, PriceLine, StickyBar],
  templateUrl: './product.html',
  styleUrl: './product.css',
})
export class Product {
  readonly slug = input.required<string>();

  private readonly content = inject(Content);
  private readonly catalog = inject(Catalog);
  private readonly seo = inject(Seo);
  private readonly analytics = inject(Analytics);
  private readonly draft = inject(Draft);
  private readonly router = inject(Router);

  protected readonly site = this.content.site;
  protected readonly delivery = this.content.delivery;

  protected readonly product = computed(() => {
    const found = this.catalog.bySlug(this.slug());
    if (!found) throw new Error(`Нет товара «${this.slug()}»`);
    return found;
  });

  protected readonly path = computed(() => `/tovar/${this.product().slug}`);
  protected readonly section = computed(() => this.content.section(this.product().section));
  protected readonly shown = computed(() => this.product().visible);
  protected readonly available = computed(() => this.product().visible && this.product().inStock);

  protected readonly similar = computed(() =>
    this.product().similar.flatMap((id) => {
      const item = this.catalog.byId(id);
      return item?.visible === true ? [item] : [];
    }),
  );

  /** Выбранная фасовка; при смене товара возвращается к фасовке по умолчанию. */
  protected readonly selected = linkedSignal(() =>
    Math.max(
      0,
      this.product().packs.findIndex((pack) => pack.default === true),
    ),
  );

  private readonly views = computed(() =>
    this.product().packs.map((p) => packView(this.product(), p)),
  );

  protected readonly options = computed<PackOption[]>(() =>
    this.views().map((view, i) => {
      const pack = this.product().packs[i];
      const months = view.courseDays === null ? 0 : courseMonths(view.courseDays);
      return {
        label: unitsLabel(view.units, this.product().unitNames),
        caption:
          pack?.badge ?? (months >= 2 ? `курс ${String(months)} мес.` : formatPrice(view.price)),
      };
    }),
  );

  private readonly view = computed(() => {
    const view = this.views()[this.selected()];
    if (!view) throw new Error('Фасовка не выбрана');
    return view;
  });

  protected readonly price = computed(() => formatPrice(this.view().price));
  protected readonly perDay = computed(() => {
    const perDay = this.view().perDay;
    return perDay === null ? null : formatPerDay(perDay);
  });
  protected readonly gift = computed(() => this.product().packs[this.selected()]?.gift);
  protected readonly total = computed(() =>
    formatPrice(this.view().price + deliveryTotal(this.view().price, this.delivery)),
  );

  /** В HTML — «за 2–4 дня»; точные даты ставим после показа (пререндер замораживает время). */
  protected readonly deliveryWhen = signal(
    `за ${String(this.delivery.daysMin)}–${String(this.delivery.daysMax)} ${plural(this.delivery.daysMax, ['день', 'дня', 'дней'])}`,
  );

  protected readonly breadcrumbs = computed(() => {
    const section = this.section();
    return [
      { name: this.site.name, path: '/' },
      ...(section ? [{ name: section.title, path: section.path }] : []),
      { name: this.product().name, path: this.path() },
    ];
  });

  constructor() {
    effect(() => {
      const product = this.product();
      this.seo.set({
        title: product.seo.title,
        description: product.seo.description,
        path: this.path(),
        image: product.images[0] ? imageUrl(product.images[0].src, 1200, 'jpg') : undefined,
        noindex: !product.visible,
        jsonLd: [
          productJsonLd(product, this.site, this.path()),
          breadcrumbJsonLd(this.site, this.breadcrumbs()),
        ],
      });
    });

    afterNextRender(() => {
      this.deliveryWhen.set(formatDeliveryWindow(deliveryWindow(new Date(), this.delivery)));
      this.selectPackFromUrl();
      this.analytics.track('view_item', { productId: this.product().id });
    });
  }

  /** `?kol=6` из рекламы: выбрать эту фасовку (после показа — пререндер не знает адреса). */
  private selectPackFromUrl(): void {
    const { kol } = parseEntryParams(window.location.search);
    const index = this.product().packs.findIndex((pack) => pack.units === kol);
    if (index >= 0) this.selected.set(index);
  }

  protected text(template: string): string {
    return this.content.text(template);
  }

  protected readonly orderHref = computed(() => orderHref(this.product().id, this.view().units));

  protected order(event: MouseEvent): void {
    event.preventDefault();
    const line = { productId: this.product().id, units: this.view().units };
    this.analytics.track('add_to_order', line);
    this.draft.put(line, this.path());
    void this.router.navigate(['/zakaz']);
  }

  protected contactConsultant(): void {
    this.analytics.track('contact_telegram', { productId: this.product().id });
  }
}
