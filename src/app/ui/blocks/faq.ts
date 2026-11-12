import { Component, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';

/** Вопросы и ответы (раскрываются без скриптов). */
@Component({
  selector: 'app-faq-block',
  templateUrl: './faq.html',
  styleUrl: './blocks.css',
})
export class FaqBlock {
  readonly block = input.required<BlockOf<'faq'>>();
}
