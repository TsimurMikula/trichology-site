import { Component, inject, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';
import { Content } from '../../core/content';

/** Абзац текста с необязательным заголовком. */
@Component({
  selector: 'app-text-block',
  templateUrl: './text.html',
  styleUrl: './blocks.css',
})
export class TextBlock {
  readonly block = input.required<BlockOf<'text'>>();
  private readonly content = inject(Content);

  protected text(template: string): string {
    return this.content.text(template);
  }
}
