import { Component, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';

/** «Как это работает»: нумерованные шаги. */
@Component({
  selector: 'app-steps-block',
  templateUrl: './steps.html',
  styleUrl: './blocks.css',
})
export class StepsBlock {
  readonly block = input.required<BlockOf<'steps'>>();
}
