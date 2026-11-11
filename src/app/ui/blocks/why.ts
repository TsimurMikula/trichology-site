import { Component, inject, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';
import { Content } from '../../core/content';

/** «Почему мы»: короткие доводы; числа из настроек подставляются в текст. */
@Component({
  selector: 'app-why-block',
  templateUrl: './why.html',
  styleUrl: './blocks.css',
})
export class WhyBlock {
  readonly block = input.required<BlockOf<'why'>>();
  private readonly content = inject(Content);

  protected text(template: string): string {
    return this.content.text(template);
  }
}
