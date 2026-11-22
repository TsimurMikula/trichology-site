import {
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  effect,
  signal,
} from '@angular/core';
import { DOCUMENT, Location } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { breadcrumbJsonLd } from '../../../../domain/jsonld';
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
import { ProductTextsLoader } from '../../core/product-texts';
import { features, quiz as quizData } from '../../core/quiz-data';
import { Seo } from '../../core/seo';
import { QuizResult } from './quiz-result';

const PATH = '/podbor';
/** «Подбираем…» на экране «Ваши ответы». */
const THINKING_MS = 2000;

type Phase = 'question' | 'profile' | 'result';

/** Подбор /podbor: вопрос на экран → «Ваши ответы» → рекомендация (товар или совет с товарами). Логика — domain/quiz. */
@Component({
  selector: 'app-quiz',
  imports: [QuizResult],
  templateUrl: './quiz.html',
})
export class QuizPage {
  private readonly content = inject(Content);
  private readonly catalog = inject(Catalog);
  private readonly analytics = inject(Analytics);
  private readonly location = inject(Location);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly texts = inject(ProductTextsLoader);

  private readonly site = this.content.site;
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
      : recommend(
          this.quiz,
          this.answers(),
          this.catalog.products,
          features,
          this.content.featured,
        ),
  );
  protected readonly recommendation = computed(() =>
    this.phase() === 'result' ? this.upcoming() : null,
  );

  /** Ответы для ?o= (адрес итога и «Сохранить себе в Telegram»). */
  protected readonly encoded = computed(() => encodeAnswers(this.quiz, this.answers(), features));

  constructor() {
    // Тексты товара итога грузим уже на «Подбираем…» — к показу итога они в кэше (ADR 0009)
    effect(() => {
      const rec = this.upcoming();
      if (rec?.kind === 'product') void this.texts.load(rec.productId);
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
    this.location.replaceState(PATH, `o=${this.encoded()}`);
    // Совет с товарами — тоже «пройден» (N51): товар — первый из «Что можно сейчас»
    const rec = this.recommendation();
    const productId = rec?.kind === 'product' ? rec.productId : rec?.productIds[0];
    if (answered && productId !== undefined) this.analytics.track('quiz_complete', { productId });
  }
}
