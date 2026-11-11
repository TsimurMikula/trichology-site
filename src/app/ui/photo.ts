import { Component, input } from '@angular/core';
import { IMAGE_SIZE, imageSrcset, imageUrl } from '../../../domain/images';

/** Главное фото страницы: AVIF / WebP / JPEG нескольких размеров, размеры заданы (нет прыжка вёрстки), грузится первым. */
@Component({
  selector: 'app-photo',
  templateUrl: './photo.html',
  styleUrl: './photo.css',
})
export class Photo {
  readonly src = input.required<string>();
  readonly alt = input.required<string>();

  protected readonly size = IMAGE_SIZE;
  protected readonly imageSrcset = imageSrcset;
  protected readonly imageUrl = imageUrl;
}
