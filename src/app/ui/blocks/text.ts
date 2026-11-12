import { Component, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';

/** Абзац текста с необязательным заголовком. */
@Component({
  selector: 'app-text-block',
  templateUrl: './text.html',
})
export class TextBlock {
  readonly block = input.required<BlockOf<'text'>>();
}
