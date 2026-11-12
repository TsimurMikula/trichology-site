import { Component, computed, input } from '@angular/core';
import { IMAGE_SHAPES, imageSizes, imageSrcset, imageUrl } from '../../../domain/images';
import type { ImageShape } from '../../../domain/images';

/**
 * Фото: AVIF / WebP / JPEG нескольких размеров, размеры заданы (нет прыжка вёрстки).
 * `priority` — только у главного фото первого экрана: оно грузится первым, остальные — по мере прокрутки.
 */
@Component({
  selector: 'app-photo',
  templateUrl: './photo.html',
  styleUrl: './photo.css',
  host: { '[class.portrait]': "shape() === 'portrait'" },
})
export class Photo {
  readonly src = input.required<string>();
  readonly alt = input.required<string>();
  /** Форма кадра: товар 3:2 (по умолчанию) или фото первого экрана 4:5. */
  readonly shape = input<ImageShape>('product');
  readonly priority = input(false);
  /** Подсказка браузеру о ширине кадра; нет — по форме. */
  readonly sizes = input<string>();

  protected readonly size = computed(() => IMAGE_SHAPES[this.shape()]);
  protected readonly sizesAttr = computed(() => this.sizes() ?? imageSizes(this.shape()));
  protected readonly imageSrcset = imageSrcset;
  /** Запасной файл — средний по ширине. */
  protected readonly fallback = computed(() => {
    const { widths } = this.size();
    return imageUrl(this.src(), widths[1], 'jpg');
  });
}
