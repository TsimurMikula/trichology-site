import { Component, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';

/** Что обычно происходит по неделям и месяцам применения; без обещаний результата. */
@Component({
  selector: 'app-timeline-block',
  templateUrl: './timeline.html',
  styleUrl: './blocks.css',
})
export class TimelineBlock {
  readonly block = input.required<BlockOf<'timeline'>>();
}
