import { Component, inject, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';
import { Analytics } from '../../core/analytics';
import { Content } from '../../core/content';

/** Ссылка на консультанта в Telegram. */
@Component({
  selector: 'app-consultant-block',
  templateUrl: './consultant.html',
  styleUrl: './blocks.css',
})
export class ConsultantBlock {
  readonly block = input.required<BlockOf<'consultant'>>();
  private readonly analytics = inject(Analytics);
  protected readonly url = `https://t.me/${inject(Content).site.consultant.telegram}`;

  protected contact(): void {
    this.analytics.track('contact_telegram');
  }
}
