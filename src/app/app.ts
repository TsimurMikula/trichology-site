import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { splitLink } from '../../domain/links';
import { pageUrl } from '../../domain/track';
import { Analytics } from './core/analytics';
import { site } from './core/site-data';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  // Меню и подвал — из site.json → nav (ссылки проверяет validateContent)
  template: `<header class="top">
      <a class="logo" routerLink="/">{{ name }}</a>
      @for (link of nav.header; track link.path) {
        @let to = split(link.path);
        <a class="catalog" [routerLink]="to.path" [fragment]="to.fragment">{{ link.title }}</a>
      }
    </header>
    <router-outlet />
    <footer class="foot">
      @for (group of nav.footer; track group.title) {
        <nav [attr.aria-label]="group.title">
          @for (link of group.links; track link.path) {
            @let to = split(link.path);
            <a [routerLink]="to.path" [fragment]="to.fragment">{{ link.title }}</a>
          }
        </nav>
      }
    </footer>`,
  styleUrl: './app.css',
})
export class App {
  protected readonly name = site.name;
  protected readonly nav = site.nav;
  protected readonly split = splitLink;

  constructor() {
    // Просмотр — при каждой смене страницы, в браузере (при пререндере аналитики нет)
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      const analytics = inject(Analytics);
      inject(Router)
        .events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
        .subscribe((e) => {
          // С метками рекламы: без них Метрика и GA4 считают заход прямым
          analytics.track('page_view', { path: pageUrl(e.urlAfterRedirects) });
        });
    }
  }
}
