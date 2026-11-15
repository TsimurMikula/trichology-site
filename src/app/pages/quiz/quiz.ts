import {
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { DOCUMENT, Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { breadcrumbJsonLd } from '../../../../domain/jsonld';
import {
  deliveryTotal,
  formatPerDay,
  formatPrice,
  orderHref,
  packView,
  pickPack,
  toFreeDelivery,
} from '../../../../domain/pricing';
import {
  answerQuestion,
  answerSummary,
  encodeAnswers,
  previousStep,
  quizForCatalog,
  recommend,
  startQuiz,
  type QuizState,
} from '../../../../domain/quiz';
import { Analytics } from '../../core/analytics';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { deliveryWhen } from '../../core/delivery-when';
import { Attribution } from '../../core/attribution';
import { Draft } from '../../core/draft';
import { features, quiz as quizData } from '../../core/quiz-data';
import { Seo } from '../../core/seo';
import { PackSwitch, packOptions } from '../../ui/pack-switch';
import { Photo } from '../../ui/photo';
import { PriceLine } from '../../ui/price-line';
import { ProductCard } from '../../ui/product-card';
import { StickyBar } from '../../ui/sticky-bar';

const PATH = '/podbor';
/** «Подбираем…» на экране «Ваши ответы». */
const THINKING_MS = 2000;

type Phase = 'question' | 'profile' | 'result';

/** Подбор /podbor: вопрос на экран → «Ваши ответы» → рекомендация (товар или совет с товарами). Логика — domain/quiz. */
@Component({
  selector: 'app-quiz',
  imports: [RouterLink, PackSwitch, Photo, PriceLine, ProductCard, StickyBar],
  templateUrl: './quiz.html',
})
export class QuizPage {
  private readonly content = inject(Content);
  private readonly catalog = inject(Catalog);
  private readonly analytics = inject(Analytics);
  private readonly draft = inject(Draft);
  private readonly attribution = inject(Attribution);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly site = this.content.site;
  protected readonly payLine = this.content.payLine;
  protected readonly features = features;
  /** Вопрос о беременности — только когда есть товар с пометкой «можно» (N58). */
  protected readonly quiz = quizForCatalog(quizData, this.catalog.products);
  protected readonly telegramUrl = this.content.telegramUrl;

  /** В HTML — первый вопрос (пререндер); ?cel= и ?o= читаем после показа. */
  private readonly state = signal<QuizState>(
    startQuiz(this.quiz, { cel: null, o: null }, features),
  );
  protected readonly phase = signal<Phase>('question');
  private started = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly answers = computed(() => this.state().answers);
  protected readonly question = computed(() => {
    const { step } = this.state();
    return step.kind === 'question' ? step : null;
  });
  protected readonly summary = computed(() => answerSummary(this.quiz, this.answers(), features));

  protected readonly recommendation = computed(() =>
    this.phase() === 'result'
      ? recommend(this.quiz, this.answers(), this.catalog.products, features)
      : null,
  );

  /** Товар рекомендации, его фасовки и добавки — только когда итог с товаром. */
  protected readonly offer = computed(() => {
    const rec = this.recommendation();
    if (rec?.kind !== 'product') return null;
    const product = this.catalog.byId(rec.productId);
    if (!product) return null;
    const addons = rec.addons.flatMap(({ productId, checked }) => {
      const addon = this.catalog.byId(productId);
      if (!addon) return [];
      const pack = pickPack(addon, null);
      const { price } = packView(addon, pack);
      return [{ product: addon, units: pack.units, price, priceText: formatPrice(price), checked }];
    });
    return { rec, product, addons, options: packOptions(product) };
  });

  /** Совет: что можно сейчас — товары карточками (N51); пусто — кнопка каталога. */
  protected readonly adviceProducts = computed(() => {
    const rec = this.recommendation();
    return rec?.kind === 'advice'
      ? rec.productIds.flatMap((id) => {
          const product = this.catalog.byId(id);
          return product ? [product] : [];
        })
      : [];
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

  private readonly view = computed(() => {
    const offer = this.offer();
    const pack = offer?.product.packs[this.selected()];
    return offer && pack ? packView(offer.product, pack) : null;
  });
  protected readonly price = computed(() => formatPrice(this.view()?.price ?? 0));
  protected readonly perDay = computed(() => {
    const perDay = this.view()?.perDay ?? null;
    return perDay === null ? null : formatPerDay(perDay);
  });
  protected readonly gift = computed(() => this.offer()?.product.packs[this.selected()]?.gift);
  /** Товар и отмеченные «Применяют вместе». */
  private readonly goods = computed(
    () =>
      (this.view()?.price ?? 0) +
      (this.offer()?.addons ?? []).reduce(
        (sum, a, i) => sum + (this.addonOn()[i] ? a.price : 0),
        0,
      ),
  );
  protected readonly total = computed(() =>
    formatPrice(this.goods() + deliveryTotal(this.goods(), this.content.delivery)),
  );
  /** Сколько не хватает до бесплатной доставки (порог из delivery.json); 0 — уже бесплатно. */
  protected readonly toFree = computed(() => toFreeDelivery(this.goods(), this.content.delivery));
  protected readonly formatPrice = formatPrice;
  protected readonly orderHref = computed(() => {
    const offer = this.offer();
    const view = this.view();
    return offer && view ? orderHref(offer.product.id, view.units) : '/zakaz';
  });

  protected readonly shareUrl = computed(() => {
    const url = `${this.site.domain}${PATH}?o=${encodeAnswers(this.quiz, this.answers(), features)}`;
    return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent('Мой подбор средства для волос')}`;
  });

  /** В HTML — «за 2–4 дня»; точные даты ставим после показа (пререндер замораживает время). */
  protected readonly deliveryWhen = deliveryWhen(this.content.delivery);

  constructor() {
    inject(Seo).set({
      title: this.quiz.seo.title,
      description: this.quiz.seo.description,
      path: PATH,
      jsonLd: [
        breadcrumbJsonLd(this.site, [
          { name: this.site.name, path: '/' },
          { name: 'Подобрать средство', path: PATH },
        ]),
      ],
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
    });
    afterNextRender(() => {
      const params = new URLSearchParams(window.location.search);
      const state = startQuiz(this.quiz, { cel: params.get('cel'), o: params.get('o') }, features);
      this.state.set(state);
      if (state.step.kind === 'done') this.showResult(false);
      // Нужный шаг уже на экране — показываем подбор (скрипт в index.html прятал вопрос 1)
      afterNextRender(
        () => {
          this.document.documentElement.classList.remove('quiz-wait');
        },
        { injector: this.injector },
      );
    });
  }

  protected answer(optionId: string): void {
    const q = this.question();
    if (!q) return;
    if (!this.started) {
      this.started = true;
      this.analytics.track('quiz_start');
    }
    const next = answerQuestion(this.quiz, this.answers(), q.question.id, optionId, features);
    this.state.set(next);
    if (next.step.kind === 'done') this.showProfile();
  }

  protected back(): void {
    const q = this.question();
    const step = previousStep(this.quiz, this.answers(), q ? q.question.id : null, features);
    if (!step) return;
    clearTimeout(this.timer);
    this.state.update((s) => ({ ...s, step }));
    this.phase.set('question');
    this.location.replaceState(PATH);
  }

  protected restart(): void {
    clearTimeout(this.timer);
    this.state.set(startQuiz(this.quiz, { cel: null, o: null }, features));
    this.phase.set('question');
    this.location.replaceState(PATH);
  }

  private showProfile(): void {
    this.phase.set('profile');
    this.timer = setTimeout(() => {
      this.showResult(true);
    }, THINKING_MS);
  }

  /**
   * Итог: ответы — в адрес (обновление страницы и «Сохранить в Telegram» ведут сюда же).
   * «Подбор пройден» — только после ответов и только с товаром (у совета — с товарами): ссылку ?o= не считаем.
   */
  private showResult(answered: boolean): void {
    this.phase.set('result');
    this.location.replaceState(PATH, `o=${encodeAnswers(this.quiz, this.answers(), features)}`);
    // Совет с товарами — тоже «пройден» (N51): товар — первый из «Что можно сейчас»
    const productId = this.offer()?.product.id ?? this.adviceProducts()[0]?.id;
    if (answered && productId !== undefined) this.analytics.track('quiz_complete', { productId });
  }

  /** Переход из совета на карточку: друг увидит в заказе, из какого итога подбора пришли. */
  protected openAdviceProduct(): void {
    const rec = this.recommendation();
    if (rec?.kind === 'advice' && rec.rule !== null) this.attribution.noteQuiz(rec.rule);
  }

  protected toggleAddon(i: number): void {
    this.addonOn.update((on) => on.map((x, j) => (j === i ? !x : x)));
  }

  protected order(event: MouseEvent): void {
    const offer = this.offer();
    const view = this.view();
    if (!offer || !view) return;
    event.preventDefault();
    const lines = [
      { productId: offer.product.id, units: view.units },
      ...offer.addons.flatMap((a, i) =>
        this.addonOn()[i] ? [{ productId: a.product.id, units: a.units }] : [],
      ),
    ];
    for (const line of lines) {
      this.draft.add(line, PATH);
    }
    this.attribution.noteQuiz(offer.rec.rule);
    void this.router.navigate(['/zakaz']);
  }

  protected contactTelegram(): void {
    this.analytics.track('contact_telegram');
  }
}
