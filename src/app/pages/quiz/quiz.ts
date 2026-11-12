import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { breadcrumbJsonLd } from '../../../../domain/jsonld';
import {
  deliveryDays,
  deliveryTotal,
  deliveryWindow,
  formatDeliveryWindow,
} from '../../../../domain/delivery';
import {
  formatPerDay,
  formatPrice,
  orderHref,
  packView,
  pickPack,
} from '../../../../domain/pricing';
import {
  answerQuestion,
  answerSummary,
  encodeAnswers,
  previousStep,
  recommend,
  startQuiz,
  type QuizState,
} from '../../../../domain/quiz';
import { Analytics } from '../../core/analytics';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { Draft } from '../../core/draft';
import { features, quiz } from '../../core/quiz-data';
import { Seo } from '../../core/seo';
import { PackSwitch, packOptions } from '../../ui/pack-switch';
import { PriceLine } from '../../ui/price-line';
import { StickyBar } from '../../ui/sticky-bar';

const PATH = '/podbor';
/** «Подбираем…» на экране «Ваш профиль». */
const THINKING_MS = 2000;

type Phase = 'question' | 'profile' | 'result';

/** Подбор /podbor: вопрос на экран → «Ваш профиль» → рекомендация (товар или совет). Логика — domain/quiz. */
@Component({
  selector: 'app-quiz',
  imports: [RouterLink, PackSwitch, PriceLine, StickyBar],
  templateUrl: './quiz.html',
  styleUrl: './quiz.css',
})
export class QuizPage {
  private readonly content = inject(Content);
  private readonly catalog = inject(Catalog);
  private readonly analytics = inject(Analytics);
  private readonly draft = inject(Draft);
  private readonly router = inject(Router);
  private readonly location = inject(Location);

  protected readonly site = this.content.site;
  protected readonly features = features;
  protected readonly consultantUrl = `https://t.me/${this.site.consultant.telegram}`;

  /** В HTML — первый вопрос (пререндер); ?cel= и ?o= читаем после показа. */
  private readonly state = signal<QuizState>(startQuiz(quiz, { cel: null, o: null }, features));
  protected readonly phase = signal<Phase>('question');
  private started = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly answers = computed(() => this.state().answers);
  protected readonly question = computed(() => {
    const { step } = this.state();
    return step.kind === 'question' ? step : null;
  });
  protected readonly summary = computed(() => answerSummary(quiz, this.answers(), features));

  protected readonly recommendation = computed(() =>
    this.phase() === 'result'
      ? recommend(quiz, this.answers(), this.catalog.products, features)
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
  protected readonly total = computed(() => {
    const goods =
      (this.view()?.price ?? 0) +
      (this.offer()?.addons ?? []).reduce(
        (sum, a, i) => sum + (this.addonOn()[i] ? a.price : 0),
        0,
      );
    return formatPrice(goods + deliveryTotal(goods, this.content.delivery));
  });
  protected readonly orderHref = computed(() => {
    const offer = this.offer();
    const view = this.view();
    return offer && view ? orderHref(offer.product.id, view.units) : '/zakaz';
  });

  protected readonly shareUrl = computed(() => {
    const url = `${this.site.domain}${PATH}?o=${encodeAnswers(quiz, this.answers(), features)}`;
    return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent('Мой подбор средства для волос')}`;
  });

  /** В HTML — «за 2–4 дня»; точные даты ставим после показа (пререндер замораживает время). */
  protected readonly deliveryWhen = signal(`за ${deliveryDays(this.content.delivery)}`);

  constructor() {
    inject(Seo).set({
      title: quiz.seo.title,
      description: quiz.seo.description,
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
      this.deliveryWhen.set(
        formatDeliveryWindow(deliveryWindow(new Date(), this.content.delivery)),
      );
      const params = new URLSearchParams(window.location.search);
      const state = startQuiz(quiz, { cel: params.get('cel'), o: params.get('o') }, features);
      this.state.set(state);
      if (state.step.kind === 'done') this.showResult(false);
    });
  }

  protected answer(optionId: string): void {
    const q = this.question();
    if (!q) return;
    if (!this.started) {
      this.started = true;
      this.analytics.track('quiz_start');
    }
    const next = answerQuestion(quiz, this.answers(), q.question.id, optionId, features);
    this.state.set(next);
    if (next.step.kind === 'done') this.showProfile();
  }

  protected back(): void {
    const q = this.question();
    const step = previousStep(quiz, this.answers(), q ? q.question.id : null, features);
    if (!step) return;
    clearTimeout(this.timer);
    this.state.update((s) => ({ ...s, step }));
    this.phase.set('question');
    this.location.replaceState(PATH);
  }

  protected restart(): void {
    clearTimeout(this.timer);
    this.state.set(startQuiz(quiz, { cel: null, o: null }, features));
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
   * «Подбор пройден» — только после ответов и только с товаром: открытие ссылки ?o= не считаем.
   */
  private showResult(answered: boolean): void {
    this.phase.set('result');
    this.location.replaceState(PATH, `o=${encodeAnswers(quiz, this.answers(), features)}`);
    const offer = this.offer();
    if (answered && offer) this.analytics.track('quiz_complete', { productId: offer.product.id });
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
      this.analytics.track('add_to_order', line);
      this.draft.put(line, PATH);
    }
    void this.router.navigate(['/zakaz']);
  }

  protected contactConsultant(): void {
    this.analytics.track('contact_telegram');
  }

  protected text(template: string): string {
    return this.content.text(template);
  }
}
