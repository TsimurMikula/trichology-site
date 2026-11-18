import { isPlatformBrowser } from '@angular/common';
import type { ElementRef } from '@angular/core';
import { Component, PLATFORM_ID, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { headerKind, splitLink, telegramUrl, viberUrl } from '../../domain/links';
import { pageUrl } from '../../domain/track';
import { Analytics } from './core/analytics';
import { site } from './core/site-data';

const contactLines = (c: typeof site.contacts): { text: string; href?: string }[] => {
  const viber = viberUrl(c.viber);
  return [
    { text: 'Telegram', href: telegramUrl(c.telegram) },
    ...(viber ? [{ text: 'Viber', href: viber }] : []),
    ...(c.phone ? [{ text: c.phone, href: `tel:${c.phone}` }] : []),
    ...(c.hours ? [{ text: c.hours }] : []),
  ];
};

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  // Меню и подвал — из site.json → nav (ссылки проверяет validateContent). Шапка зависит от страницы — headerKind.
  templateUrl: './app.html',
})
export class App {
  protected readonly site = site;
  protected readonly telegramUrl = telegramUrl(site.contacts.telegram);
  /** «Связаться» в подвале: только заполненное в site.json → contacts. */
  protected readonly contactLines = contactLines(site.contacts);
  protected readonly year = new Date().getFullYear();
  protected readonly split = splitLink;

  private readonly router = inject(Router);
  /** Полная шапка; на карточке — контурная кнопка подбора; на оформлении — без меню и подбора. */
  protected readonly kind = signal(headerKind(this.router.url));
  private readonly menu = viewChild<ElementRef<HTMLDetailsElement>>('menu');

  constructor() {
    const browser = isPlatformBrowser(inject(PLATFORM_ID));
    const analytics = browser ? inject(Analytics) : null;
    let lastPath: string | undefined;
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.kind.set(headerKind(e.urlAfterRedirects));
        // Меню на <details>: после перехода закрываем, иначе в приложении оно останется открытым.
        // Первую навигацию (загрузка страницы) пропускаем: меню, открытое до загрузки скриптов, не схлопывается
        const menu = this.menu()?.nativeElement;
        if (menu && e.id > 1) menu.open = false;
        // Просмотр — при каждой смене страницы, в браузере (при пререндере аналитики нет).
        // С метками рекламы: без них Метрика и GA4 считают заход прямым.
        // Смена только параметров на той же странице (фильтры каталога, N105) — не новый просмотр
        const path = e.urlAfterRedirects.split(/[?#]/)[0];
        if (path !== lastPath)
          analytics?.track('page_view', { path: pageUrl(e.urlAfterRedirects) });
        lastPath = path;
      });
  }
}
