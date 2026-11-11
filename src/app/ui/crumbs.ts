import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Crumb } from '../../../domain/jsonld';

/** Хлебные крошки: последняя — текущая страница, без ссылки. Те же крошки идут в разметку BreadcrumbList. */
@Component({
  selector: 'app-crumbs',
  imports: [RouterLink],
  template: `<nav aria-label="Навигация">
    @for (crumb of items(); track crumb.path; let last = $last) {
      @if (last) {
        <span aria-current="page">{{ crumb.name }}</span>
      } @else {
        <a [routerLink]="crumb.path">{{ crumb.name }}</a>
        <span aria-hidden="true">/</span>
      }
    }
  </nav>`,
  styleUrl: './crumbs.css',
})
export class Crumbs {
  readonly items = input.required<readonly Crumb[]>();
}
