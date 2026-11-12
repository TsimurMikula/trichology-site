import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { BlockOf } from '../../../../domain/schema';

/** Список ссылок на другие страницы сайта: так на подборки и витрины ведёт главная. */
@Component({
  selector: 'app-links-block',
  imports: [RouterLink],
  template: `@if (block().title; as title) {
      <h2 class="block-title">{{ title }}</h2>
    }
    <ul class="list">
      @for (item of block().items; track item.path) {
        <li class="item">
          <a class="item-title" [routerLink]="item.path">{{ item.title }}</a>
        </li>
      }
    </ul>`,
  styleUrl: './blocks.css',
})
export class LinksBlock {
  readonly block = input.required<BlockOf<'links'>>();
}
