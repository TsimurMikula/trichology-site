import { Component, inject, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';
import { Content } from '../../core/content';

/** Вопросы и ответы (раскрываются без скриптов). */
@Component({
  selector: 'app-faq-block',
  templateUrl: './faq.html',
  styleUrl: './blocks.css',
})
export class FaqBlock {
  readonly block = input.required<BlockOf<'faq'>>();
  private readonly content = inject(Content);

  protected text(template: string): string {
    return this.content.text(template);
  }
}
