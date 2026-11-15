import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Content } from '../core/content';

/**
 * «Не знаете, с чего начать?» → подбор (N59). Тексты — site.json → quizHint.
 * В сетке подборки — плитка на месте карточки; в каталоге — отдельный блок после всех разделов (`wide`, N60).
 */
@Component({
  selector: 'app-quiz-hint',
  imports: [RouterLink],
  template: `<div class="hint-text">
      @if (wide()) {
        <h2>{{ hint.title }}</h2>
      } @else {
        <h3>{{ hint.title }}</h3>
      }
      <p>{{ hint.text }}</p>
    </div>
    <a class="button" routerLink="/podbor" [queryParams]="{ ot: from() }">{{ hint.action }}</a>`,
  host: { '[class.wide]': 'wide()' },
})
export class QuizHint {
  /** Откуда начали подбор — `ot` (не utm, N39): «tovary», «protiv-vypadeniya». */
  readonly from = input.required<string>();
  /** Отдельный блок во всю ширину, не плитка в сетке (заголовок h2: он не внутри раздела). */
  readonly wide = input(false);
  protected readonly hint = inject(Content).site.quizHint;
}
