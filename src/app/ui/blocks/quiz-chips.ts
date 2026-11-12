import { Component, computed, input } from '@angular/core';
import { quizHref } from '../../../../domain/entry';
import type { BlockOf } from '../../../../domain/schema';
import { features } from '../../core/site-data';

/**
 * Первый вопрос подбора чипами: обычные ссылки `/podbor?cel=…&ot=…` — работают до загрузки скриптов.
 * Варианты с выключенным флагом (борода) не показываем — как в самом подборе.
 */
@Component({
  selector: 'app-quiz-chips-block',
  template: `<h2 class="block-title">{{ block().title }}</h2>
    @if (block().text; as text) {
      <p class="lead">{{ text }}</p>
    }
    <div class="chips">
      @for (item of shown(); track item.cel) {
        <a class="chip" [href]="href(item.cel)">
          <span>
            <b>{{ item.label }}</b>
            @if (item.hint; as hint) {
              <span>{{ hint }}</span>
            }
          </span>
        </a>
      }
    </div>`,
})
export class QuizChipsBlock {
  readonly block = input.required<BlockOf<'quizChips'>>();
  /** Страница, где стоят чипы, — `ot` в ссылке. */
  readonly page = input.required<string>();

  protected readonly shown = computed(() =>
    this.block().items.filter(
      (item) => item.feature === undefined || features[item.feature] === true,
    ),
  );

  protected href(cel: string): string {
    return quizHref(cel, this.page());
  }
}
