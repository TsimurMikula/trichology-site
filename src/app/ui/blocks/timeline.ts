import { Component, computed, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';
import { card } from '../../core/card-data';

/**
 * Что обычно происходит по месяцам применения; без обещаний результата.
 * Без своих `items` — общий график курса (card.json → course): главная и карточка говорят одно.
 */
@Component({
  selector: 'app-timeline-block',
  templateUrl: './timeline.html',
})
export class TimelineBlock {
  readonly block = input.required<BlockOf<'timeline'>>();
  /** Особенность курса товара (`courseNote`) — под графиком на карточке, в подборе и на витрине (N61). */
  readonly courseNote = input<string | undefined>(undefined);

  protected readonly items = computed(() => this.block().items ?? card.course.items);
  protected readonly note = computed(() => this.block().note ?? card.course.note);
}
