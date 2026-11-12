import { Component, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';

/** «Почему мы»: короткие доводы; числа из настроек подставляются в текст. */
@Component({
  selector: 'app-why-block',
  templateUrl: './why.html',
  styleUrl: './blocks.css',
})
export class WhyBlock {
  readonly block = input.required<BlockOf<'why'>>();
}
