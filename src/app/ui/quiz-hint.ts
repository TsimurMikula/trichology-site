import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Content } from '../core/content';

/**
 * «Не знаете, с чего начать?» → подбор (N59). Тексты — site.json → quizHint.
 * Отдельный блок во всю ширину после всех товаров каталога и подборки (N60, N102); не плитка в сетке.
 */
@Component({
  selector: 'app-quiz-hint',
  imports: [RouterLink],
  template: `<div class="hint-text">
      <h2>{{ hint.title }}</h2>
      <p>{{ hint.text }}</p>
    </div>
    <a class="button" routerLink="/podbor" [queryParams]="{ ot: from() }">{{ hint.action }}</a>`,
})
export class QuizHint {
  /** Откуда начали подбор — `ot` (не utm, N39): «tovary», «protiv-vypadeniya». */
  readonly from = input.required<string>();
  protected readonly hint = inject(Content).site.quizHint;
}
