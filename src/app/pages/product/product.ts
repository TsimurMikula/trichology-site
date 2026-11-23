import {
  Component,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  type Injector,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { BlockOf, ProductTexts } from '../../../../domain/schema';
import { parseEntryParams } from '../../../../domain/entry';
import { volumeOptions } from '../../../../domain/collection';
import { breadcrumbJsonLd, productJsonLd } from '../../../../domain/jsonld';
import { imageUrl } from '../../../../domain/images';
import { plural } from '../../../../domain/pricing';
import { MIN_FOR_CARD, productReviews, ratingSummary } from '../../../../domain/rating';
import { fillTexts, textVars } from '../../../../domain/text';
import { Analytics } from '../../core/analytics';
import { card } from '../../core/card-data';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { Draft } from '../../core/draft';
import { ProductTextsLoader } from '../../core/product-texts';
import { products } from '../../core/products-data';
import { reviews as allReviews } from '../../core/reviews-data';
import { Seo } from '../../core/seo';
import { Crumbs } from '../../ui/crumbs';
import { Addons, addonLines, addonsTotal, toAddon } from '../../ui/addons';
import { BuyBox } from '../../ui/buy-box';
import { Photo } from '../../ui/photo';
import { ProductCard } from '../../ui/product-card';
import { FaqBlock } from '../../ui/blocks/faq';
import { TimelineBlock } from '../../ui/blocks/timeline';

/** Для маршрута: есть ли товар с таким адресом (скрытые тоже — страница покажет «Сейчас нет»). */
export const productBySlug = (slug: string) => products.find((p) => p.slug === slug);

/** Для маршрута: тексты карточки товара (ADR 0009). */
export const productTexts = (injector: Injector, slug: string): Promise<ProductTexts> => {
  const product = productBySlug(slug);
  if (!product) throw new Error(`Нет товара «${slug}»`);
  return injector.get(ProductTextsLoader).load(product.id);
};

/**
 * Карточка товара /tovar/<slug>: две колонки на компьютере (фото липкое слева, покупка справа), на телефоне — одна.
 * Сборка знает все товары; скрытый показывает «Сейчас нет». Стили — глобальные (product.css, N55).
 */
@Component({
  selector: 'app-product',
  imports: [RouterLink, Addons, BuyBox, Crumbs, Photo, ProductCard, TimelineBlock, FaqBlock],
  templateUrl: './product.html',
})
export class Product {
  readonly slug = input.required<string>();
  /** Секции, вопросы, SEO — из `product-texts/<id>.json` (resolver маршрута, ADR 0009). */
  readonly texts = input.required<ProductTexts>();

  private readonly content = inject(Content);
  private readonly catalog = inject(Catalog);
  private readonly seo = inject(Seo);
  private readonly analytics = inject(Analytics);
  private readonly draft = inject(Draft);
  private readonly router = inject(Router);

  protected readonly site = this.content.site;
  /**
   * Сколько первых текстов о товаре на компьютере стоят под фото (N108): по замеру 66 товаров при 1280 px
   * два («Кому подходит», «Как применять») уравнивают колонки лучше всего — медиана разницы 63 px вместо 464.
   */
  protected readonly underPhoto = 2;
  protected readonly telegramUrl = this.content.telegramUrl;
  protected readonly viberUrl = this.content.viberUrl;
  /** Строки доверия у «Заказать» (card.json). */
  protected readonly trust = card.trust;
  protected readonly safeLabel = this.site.pregnancySafeLabel;
  protected readonly lactationLabel = this.site.lactationSafeLabel;
  /** «Когда ждать результат» — общий график курса, как на главной. */
  protected readonly course: BlockOf<'timeline'> = {
    type: 'timeline',
    title: 'Когда ждать результат',
  };
  /** «Не уверены?» → подбор; `ot` — откуда начали (не utm, N39). */
  protected readonly quizParams = { ot: 'tovar' };
  protected readonly delivery = this.content.delivery;
  private readonly vars = textVars(this.delivery, this.content.site.name);

  protected readonly product = computed(() => {
    const found = this.catalog.bySlug(this.slug());
    if (!found) throw new Error(`Нет товара «${this.slug()}»`);
    return fillTexts(found, this.vars);
  });
  protected readonly copy = computed(() => fillTexts(this.texts(), this.vars));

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

  /** «Объём: 100 мл · 200 мл» — соседние товары той же группы (N100); один объём — строки нет. */
  protected readonly volumes = computed(() => volumeOptions(this.product(), this.catalog.products));

  /** «Применяют вместе» галочками в блоке покупки: лосьон ↔ шампунь своей линии; видимые и в наличии; галочки сняты. */
  protected readonly together = computed(() =>
    (this.product().together ?? []).flatMap((id) => {
      const item = this.catalog.byId(id);
      return item?.visible === true && item.inStock ? [toAddon(item, 1)] : [];
    }),
  );
  protected readonly togetherOn = linkedSignal(() => this.together().map(() => false));
  protected readonly addonsTotal = computed(() => addonsTotal(this.together(), this.togetherOn()));
  protected readonly togetherTitle = card.together.title;
  /** «Лучше вместе с лосьоном» — у шампуней и масок, когда есть с чем (N98). */
  protected readonly pairHint = computed(() => {
    const { types, text, action } = card.together.hint;
    return types.includes(this.product().type) && this.together().length > 0
      ? { text, action }
      : null;
  });

  private readonly productReviews = computed(() => productReviews(allReviews, this.product().id));
  /** Отзывы на карточке — от трёх (меньше выглядит подделкой), пока их нет, блока нет. */
  protected readonly reviews = computed(() => {
    const list = this.productReviews();
    return list.length >= MIN_FOR_CARD ? list : [];
  });
  /** «4,7 из 5 · 6 отзывов» — от пяти отзывов. */
  protected readonly rating = computed(() => {
    const summary = ratingSummary(this.productReviews().map((r) => r.rating));
    return summary.show
      ? {
          label: summary.label,
          text: `${String(summary.count)} ${plural(summary.count, ['отзыв', 'отзыва', 'отзывов'])}`,
        }
      : null;
  });
  protected readonly faq = computed((): BlockOf<'faq'> | null => {
    const items = this.copy().faq;
    return items.length > 0 ? { type: 'faq', title: 'Вопросы', items } : null;
  });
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
      const { seo } = this.copy();
      this.seo.set({
        title: seo.title,
        description: seo.description,
        path: this.path(),
        image: product.images[0] ? imageUrl(product.images[0].src, 1200, 'jpg') : undefined,
        noindex: !product.visible,
        jsonLd: [
          productJsonLd(
            product,
            this.site,
            this.path(),
            seo.description,
            this.productReviews().map((r) => r.rating),
          ),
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

  protected order(event: MouseEvent): void {
    const pack = this.product().packs[this.selected()];
    if (!pack) return;
    event.preventDefault();
    const lines = [
      { productId: this.product().id, units: pack.units },
      ...addonLines(this.together(), this.togetherOn()),
    ];
    for (const line of lines) this.draft.add(line, this.path());
    void this.router.navigate(['/zakaz']);
  }

  protected contactTelegram(): void {
    this.analytics.track('contact_telegram', { productId: this.product().id });
  }
}
