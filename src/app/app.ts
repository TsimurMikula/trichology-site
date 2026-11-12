import { isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Analytics } from './core/analytics';
import { Content } from './core/content';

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
  protected readonly name = inject(Content).site.name;

  constructor() {
    // Просмотр — при каждой смене страницы, в браузере (при пререндере аналитики нет)
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      const analytics = inject(Analytics);
      inject(Router)
        .events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
        .subscribe((e) => {
          analytics.track('page_view', { path: e.urlAfterRedirects.split(/[?#]/)[0] ?? '/' });
        });
    }
  }
}
