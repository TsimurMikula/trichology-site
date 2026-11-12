import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { splitLink } from '../../../../domain/links';
import type { BlockOf } from '../../../../domain/schema';
import { Photo } from '../photo';

/** Первый экран-проблема: заголовок, кнопка, строки доверия, фото 4:5; под ним — линии-волосы (DESIGN §1). */
@Component({
  selector: 'app-intro-block',
  imports: [Photo, RouterLink],
  templateUrl: './intro.html',
})
export class IntroBlock {
  readonly block = input.required<BlockOf<'intro'>>();
  protected readonly split = splitLink;
}
