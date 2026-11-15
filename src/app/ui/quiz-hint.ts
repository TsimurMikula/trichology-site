import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Content } from '../core/content';

/** Плитка в сетке каталога и подборок: «Не знаете, с чего начать?» → подбор (N59). Тексты — site.json → quizHint. */
@Component({
  selector: 'app-quiz-hint',
  imports: [RouterLink],
  template: `<h3>{{ hint.title }}</h3>
    <p>{{ hint.text }}</p>
    <a class="button" routerLink="/podbor" [queryParams]="{ ot: from() }">{{ hint.action }}</a>`,
})
export class QuizHint {
  /** Откуда начали подбор — `ot` (не utm, N39): «tovary», «protiv-vypadeniya». */
  readonly from = input.required<string>();
  protected readonly hint = inject(Content).site.quizHint;
}
