import {
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  effect,
  linkedSignal,
  signal,
} from '@angular/core';
import { DOCUMENT, Location } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { breadcrumbJsonLd } from '../../../../domain/jsonld';
import type { BlockOf, ProductTexts } from '../../../../domain/schema';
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
import { card } from '../../core/card-data';
import { Attribution } from '../../core/attribution';
import { Draft } from '../../core/draft';
import { ProductTextsLoader } from '../../core/product-texts';
import { features, quiz as quizData } from '../../core/quiz-data';
import { Seo } from '../../core/seo';
import { Addons, addonLines, addonsTotal, toAddon } from '../../ui/addons';
import { BuyBox } from '../../ui/buy-box';
import { Photo } from '../../ui/photo';
import { ProductCard } from '../../ui/product-card';
import { TimelineBlock } from '../../ui/blocks/timeline';

const PATH = '/podbor';
/** «Подбираем…» на экране «Ваши ответы». */
const THINKING_MS = 2000;

type Phase = 'question' | 'profile' | 'result';

/** Подбор /podbor: вопрос на экран → «Ваши ответы» → рекомендация (товар или совет с товарами). Логика — domain/quiz. */
@Component({
  selector: 'app-quiz',
  imports: [RouterLink, Addons, BuyBox, Photo, ProductCard, TimelineBlock],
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
  private readonly texts = inject(ProductTextsLoader);

  protected readonly site = this.content.site;
  protected readonly features = features;
  /** Метка «Рекомендуем» над итогом, если товар из акцента (N107). */
  protected readonly featured = this.content.featured;
  protected readonly pickLabel = this.content.site.featured.label;
  /** Вопрос о беременности — только когда есть товар с пометкой «можно» (N58). */
  protected readonly quiz = quizForCatalog(quizData, this.catalog.products);

  /**
   * В HTML — первый вопрос (`/podbor`) или второй (`/podbor/rost` — первый ответ в адресе, готовая страница, N62):
   * сервер и браузер начинают с одного шага. ?cel= и ?o= читаем после показа.
   */
  private readonly state = signal<QuizState>(
    startQuiz(
      this.quiz,
      { cel: inject(ActivatedRoute).snapshot.paramMap.get('cel'), o: null },
      features,
    ),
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

  /** Итог считаем уже на «Подбираем…» — тексты товара успевают загрузиться к показу. */
  private readonly upcoming = computed(() =>
    this.phase() === 'question'
      ? null
      : recommend(this.quiz, this.answers(), this.catalog.products, features),
  );
  protected readonly recommendation = computed(() =>
    this.phase() === 'result' ? this.upcoming() : null,
  );

  /**
   * Тексты карточки товара итога (ADR 0009): «Кому подходит», «Как применять».
   * Не `resource`: он тянет в общий стартовый код ≈ 1,7 КБ на всех страницах.
   */
  private readonly offerTexts = signal<{ id: string; texts: ProductTexts } | null>(null);

  /** Товар рекомендации, его фасовки и добавки — только когда итог с товаром. */
  protected readonly offer = computed(() => {
    const rec = this.recommendation();
    if (rec?.kind !== 'product') return null;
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
    const url = `${this.site.domain}${PATH}?o=${encodeAnswers(this.quiz, this.answers(), features)}`;
    return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent('Мой подбор средства для волос')}`;
  });

  constructor() {
    effect(() => {
      const rec = this.upcoming();
      if (rec?.kind !== 'product' || this.offerTexts()?.id === rec.productId) return;
      const id = rec.productId;
      void this.texts.load(id).then((texts) => {
        this.offerTexts.set({ id, texts });
      });
    });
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
      if (params.has('cel') || params.has('o')) {
        const state = startQuiz(
          this.quiz,
          { cel: params.get('cel'), o: params.get('o') },
          features,
        );
        this.state.set(state);
        if (state.step.kind === 'done') this.showResult(false);
      }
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
