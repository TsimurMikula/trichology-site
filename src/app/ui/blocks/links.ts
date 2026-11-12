import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { splitLink } from '../../../../domain/links';
import type { BlockOf } from '../../../../domain/schema';

/** Ссылки на другие страницы сайта: списком (`layout: list`, по умолчанию) или плитками (`tiles`). */
@Component({
  selector: 'app-links-block',
  imports: [RouterLink],
  template: `@if (block().title; as title) {
      <h2 class="block-title">{{ title }}</h2>
    }
    <ul class="list" [class.tiles]="block().layout === 'tiles'">
      @for (item of block().items; track item.path) {
        @let link = split(item.path);
        <li class="item">
          <a class="item-title" [routerLink]="link.path" [fragment]="link.fragment">{{
            item.title
          }}</a>
        </li>
      }
    </ul>`,
  styleUrl: './blocks.css',
})
export class LinksBlock {
  readonly block = input.required<BlockOf<'links'>>();
  protected readonly split = splitLink;
}
