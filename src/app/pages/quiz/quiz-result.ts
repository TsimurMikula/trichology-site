import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { plural } from '../../../../domain/pricing';
import type { Recommendation } from '../../../../domain/quiz';
import type { BlockOf, Product, ProductTexts } from '../../../../domain/schema';
import { Attribution } from '../../core/attribution';
import { card } from '../../core/card-data';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { Draft } from '../../core/draft';
import { ProductTextsLoader } from '../../core/product-texts';
import { features, quiz } from '../../core/quiz-data';
import { Addons, addonLines, addonsTotal, toAddon } from '../../ui/addons';
import { BuyBox } from '../../ui/buy-box';
import { Photo } from '../../ui/photo';
import { ProductCard } from '../../ui/product-card';
import { TimelineBlock } from '../../ui/blocks/timeline';

const PATH = '/podbor';

/**
 * Итог подбора: главный товар с покупкой и «Ещё подходят» (N114) или совет с товарами (N51).
 * Отдельный кусок JS (`@defer` в quiz.html): на стартовом экране подбора нужен только вопрос.
 */
@Component({
  selector: 'app-quiz-result',
  imports: [RouterLink, Addons, BuyBox, Photo, ProductCard, TimelineBlock],
  templateUrl: './quiz-result.html',
})
export class QuizResult {
  readonly rec = input.required<Recommendation>();
  /** «Вы ответили: …». */
  readonly summary = input.required<string>();
  /** ?o= для «Сохранить себе в Telegram». */
  readonly encoded = input.required<string>();

  private readonly content = inject(Content);
  private readonly catalog = inject(Catalog);
  private readonly draft = inject(Draft);
  private readonly attribution = inject(Attribution);
  private readonly router = inject(Router);
  private readonly texts = inject(ProductTextsLoader);

  protected readonly quiz = quiz;
  protected readonly features = features;
  /** Метка «Рекомендуем» над итогом, если товар из акцента (N107). */
  protected readonly featured = this.content.featured;
  protected readonly pickLabel = this.content.site.featured.label;

  /**
   * Тексты карточки товара итога (ADR 0009): «Кому подходит», «Как применять».
   * Не `resource`: он тянет в общий стартовый код ≈ 1,7 КБ на всех страницах.
   */
  private readonly offerTexts = signal<{ id: string; texts: ProductTexts } | null>(null);

  /** Товар рекомендации, его фасовки и добавки — только когда итог с товаром. */
  protected readonly offer = computed(() => {
    const rec = this.rec();
    if (rec.kind !== 'product') return null;
    const product = this.catalog.byId(rec.productId);
    if (!product) return null;
    const addons = rec.addons.flatMap(({ productId, checked }) => {
      const addon = this.catalog.byId(productId);
      return addon ? [{ ...toAddon(addon), checked }] : [];
    });
    // До покупки — «Кому подходит», «Как применять» (card.json → quizSections, N60)
    const loaded = this.offerTexts();
    const sections = loaded?.id === product.id ? loaded.texts.sections : [];
    const about = card.quizSections.flatMap((id) => sections.filter((p) => p.id === id));
    return { rec, product, addons, about };
  });

  private readonly products = (ids: readonly string[]): Product[] =>
    ids.flatMap((id) => {
      const product = this.catalog.byId(id);
      return product ? [product] : [];
    });

  /**
   * Ещё подходят (N114): 2 видно сразу, остальные — по «Показать ещё N подходящих».
   * Строка у каждого — его «для чего» на карточке товара; о цене в тексте ни слова.
   */
  protected readonly others = computed(() => {
    const rec = this.rec();
    if (rec.kind !== 'product') return null;
    const more = this.products(rec.more);
    const word = plural(more.length, ['подходящий', 'подходящих', 'подходящих']);
    return {
      shown: this.products(rec.alternates),
      more,
      moreLabel: `Показать ещё ${String(more.length)} ${word}`,
    };
  });
  /** «Показать ещё» раскрыт; новый итог — снова свёрнут. */
  protected readonly showMore = linkedSignal(() => {
    this.rec();
    return false;
  });

  /** Совет: что можно сейчас — товары карточками (N51); пусто — кнопка каталога. */
  protected readonly adviceProducts = computed(() => {
    const rec = this.rec();
    return rec.kind === 'advice' ? this.products(rec.productIds) : [];
  });

  /** Выбранная фасовка; по умолчанию — из правила подбора. */
  protected readonly selected = linkedSignal(() => {
    const offer = this.offer();
    return offer
      ? Math.max(
          0,
          offer.product.packs.findIndex((p) => p.units === offer.rec.pack),
        )
      : 0;
  });
  protected readonly addonOn = linkedSignal(() => this.offer()?.addons.map((a) => a.checked) ?? []);

  /** Сумма отмеченных «Применяют вместе», копейки: блок покупки добавляет её к доставке и сумме. */
  protected readonly addonsTotal = computed(() =>
    addonsTotal(this.offer()?.addons ?? [], this.addonOn()),
  );
  /** Строки доверия под «Заказать» — как на карточке (card.json). */
  protected readonly trust = card.trust;
  /** «Когда ждать результат» — общий график курса, как на карточке и главной. */
  protected readonly course: BlockOf<'timeline'> = {
    type: 'timeline',
    title: 'Когда ждать результат',
  };

  protected readonly shareUrl = computed(() => {
    const url = `${this.content.site.domain}${PATH}?o=${this.encoded()}`;
    return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent('Мой подбор средства для волос')}`;
  });

  constructor() {
    effect(() => {
      const rec = this.rec();
      if (rec.kind !== 'product' || this.offerTexts()?.id === rec.productId) return;
      const id = rec.productId;
      void this.texts.load(id).then((texts) => {
        this.offerTexts.set({ id, texts });
      });
    });
  }

  /** Переход из итога на карточку другого товара: друг увидит в заказе, из какого итога подбора пришли. */
  protected openOther(): void {
    const { rule } = this.rec();
    if (rule) this.attribution.noteQuiz(rule);
  }

  protected order(event: MouseEvent): void {
    const offer = this.offer();
    const pack = offer?.product.packs[this.selected()];
    if (!offer || !pack) return;
    event.preventDefault();
    const lines = [
      { productId: offer.product.id, units: pack.units },
      ...addonLines(offer.addons, this.addonOn()),
    ];
    for (const line of lines) {
      this.draft.add(line, PATH);
    }
    this.attribution.noteQuiz(offer.rec.rule);
    void this.router.navigate(['/zakaz']);
  }
}
