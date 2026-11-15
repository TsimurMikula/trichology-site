import {
  Component,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { BlockOf } from '../../../../domain/schema';
import { parseEntryParams } from '../../../../domain/entry';
import { breadcrumbJsonLd, productJsonLd } from '../../../../domain/jsonld';
import { imageUrl } from '../../../../domain/images';
import { fillTexts, textVars } from '../../../../domain/text';
import {
  deliveryTotal,
  formatPerDay,
  formatPrice,
  orderHref,
  packView,
  toKopecks,
} from '../../../../domain/pricing';
import { Analytics } from '../../core/analytics';
import { card } from '../../core/card-data';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { deliveryWhen } from '../../core/delivery-when';
import { Draft } from '../../core/draft';
import { Seo } from '../../core/seo';
import { Crumbs } from '../../ui/crumbs';
import { PackSwitch, packOptions } from '../../ui/pack-switch';
import { Photo } from '../../ui/photo';
import { PriceLine } from '../../ui/price-line';
import { ProductCard } from '../../ui/product-card';
import { StickyBar } from '../../ui/sticky-bar';
import { FaqBlock } from '../../ui/blocks/faq';
import { TimelineBlock } from '../../ui/blocks/timeline';

/**
 * Карточка товара /tovar/<slug>: две колонки на компьютере (фото липкое слева, покупка справа), на телефоне — одна.
 * Сборка знает все товары; скрытый показывает «Сейчас нет». Стили — глобальные (product.css, N55).
 */
@Component({
  selector: 'app-product',
  imports: [
    RouterLink,
    Crumbs,
    PackSwitch,
    Photo,
    PriceLine,
    ProductCard,
    StickyBar,
    TimelineBlock,
    FaqBlock,
  ],
  templateUrl: './product.html',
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
  protected readonly telegramUrl = this.content.telegramUrl;
  protected readonly viberUrl = this.content.viberUrl;
  /** Строки доверия у «Заказать» (card.json). */
  protected readonly trust = card.trust;
  protected readonly safeLabel = this.site.pregnancySafeLabel;
  /** «Когда ждать результат» — общий график курса, как на главной. */
  protected readonly course: BlockOf<'timeline'> = {
    type: 'timeline',
    title: 'Когда ждать результат',
  };
  /** «Не уверены?» → подбор; `ot` — откуда начали (не utm, N39). */
  protected readonly quizParams = { ot: 'tovar' };
  protected readonly delivery = this.content.delivery;

  protected readonly product = computed(() => {
    const found = this.catalog.bySlug(this.slug());
    if (!found) throw new Error(`Нет товара «${this.slug()}»`);
    return fillTexts(found, textVars(this.delivery));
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

  protected readonly options = computed(() => packOptions(this.product()));

  private readonly view = computed(() => {
    const pack = this.product().packs[this.selected()];
    if (!pack) throw new Error('Фасовка не выбрана');
    return packView(this.product(), pack);
  });

  protected readonly price = computed(() => formatPrice(this.view().price));
  protected readonly perDay = computed(() => {
    const perDay = this.view().perDay;
    return perDay === null ? null : formatPerDay(perDay);
  });
  protected readonly gift = computed(() => this.product().packs[this.selected()]?.gift);
  /** Экономия курса против штук по отдельности: зачёркнутая цена и сумма; null — нет. */
  protected readonly saving = computed(() => {
    const { saving, fullPrice } = this.view();
    return saving > 0 ? { full: formatPrice(fullPrice), amount: formatPrice(saving) } : null;
  });
  /** «Доставка 5 BYN, от 300 BYN — бесплатно» или «Доставка бесплатно», если фасовка дороже порога. */
  protected readonly deliveryLine = computed(() =>
    deliveryTotal(this.view().price, this.delivery) === 0
      ? 'Доставка бесплатно'
      : `Доставка ${formatPrice(toKopecks(this.delivery.price))}, от ${formatPrice(toKopecks(this.delivery.freeFrom))} — бесплатно`,
  );
  protected readonly reviews = computed(() => this.product().reviews ?? []);
  protected readonly faq = computed((): BlockOf<'faq'> | null => {
    const items = this.product().faq;
    return items.length > 0 ? { type: 'faq', title: 'Вопросы', items } : null;
  });
  protected readonly total = computed(() =>
    formatPrice(this.view().price + deliveryTotal(this.view().price, this.delivery)),
  );

  /** В HTML — «за 2–4 дня»; точные даты ставим после показа (пререндер замораживает время). */
  protected readonly deliveryWhen = deliveryWhen(this.delivery);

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

  protected readonly orderHref = computed(() => orderHref(this.product().id, this.view().units));

  protected order(event: MouseEvent): void {
    event.preventDefault();
    const line = { productId: this.product().id, units: this.view().units };
    this.draft.add(line, this.path());
    void this.router.navigate(['/zakaz']);
  }

  protected contactTelegram(): void {
    this.analytics.track('contact_telegram', { productId: this.product().id });
  }
}
