import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { pageUrl } from '../../domain/track';
import { Analytics } from './core/analytics';
import { site } from './core/site-data';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `<header class="top">
      <a class="logo" routerLink="/">{{ name }}</a>
      <a class="catalog" routerLink="/tovary">Товары</a>
    </header>
    <router-outlet />
    <footer class="foot">
      <nav aria-label="Информация">
        <a routerLink="/dostavka-oplata">Доставка и оплата</a>
        <a routerLink="/vozvrat">Возврат</a>
        <a routerLink="/politika">Конфиденциальность</a>
        <a routerLink="/kontakty">Контакты</a>
      </nav>
    </footer>`,
  styleUrl: './app.css',
})
export class App {
  protected readonly name = site.name;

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
