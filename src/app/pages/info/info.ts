import { Component, computed, effect, inject, input } from '@angular/core';
import { breadcrumbJsonLd } from '../../../../domain/jsonld';
import { Content } from '../../core/content';
import { infoPages } from '../../core/pages-data';
import { Seo } from '../../core/seo';
import { BlockList } from '../../ui/blocks/block-list';
import { Crumbs } from '../../ui/crumbs';

/** Служебные страницы (доставка и оплата, возврат, политика, контакты): текст из `pages.json`. */
@Component({
  selector: 'app-info',
  imports: [BlockList, Crumbs],
  template: `<main class="page">
    <app-crumbs [items]="crumbs()" />
    <h1>{{ page().h1 }}</h1>
    <app-block-list [blocks]="page().blocks" [entry]="path()" />
    @if (path() === '/kontakty') {
      <section class="contacts">
        <p>
          Вопрос по заказу или доставке — Telegram:
          <a [href]="telegramUrl">&#64;{{ site.contacts.telegram }}</a>
        </p>
        @if (viberUrl; as viber) {
          <p>
            Viber: <a [href]="viber">{{ site.contacts.viber }}</a>
          </p>
        }
        @if (site.contacts.phone; as phone) {
          <p>
            Телефон: <a [href]="'tel:' + phone">{{ phone }}</a>
          </p>
        }
        @if (site.contacts.hours; as hours) {
          <p>Часы работы: {{ hours }}</p>
        }
        @if (site.contacts.requisites; as requisites) {
          <p class="requisites">{{ requisites }}</p>
        }
      </section>
    }
  </main>`,
  styleUrl: './info.css',
})
export class Info {
  /** Адрес страницы из данных маршрута. */
  readonly path = input.required<string>();

  private readonly content = inject(Content);
  protected readonly site = this.content.site;
  protected readonly telegramUrl = this.content.telegramUrl;
  protected readonly viberUrl = this.content.viberUrl;
  protected readonly page = computed(() => {
    const found = infoPages.find((p) => p.path === this.path());
    if (!found) throw new Error(`Нет служебной страницы «${this.path()}»`);
    return found;
  });
  protected readonly crumbs = computed(() => [
    { name: this.site.name, path: '/' },
    { name: this.page().h1, path: this.path() },
  ]);

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const { seo: meta } = this.page();
      seo.set({
        title: meta.title,
        description: meta.description,
        path: this.path(),
        jsonLd: [breadcrumbJsonLd(this.site, this.crumbs())],
      });
    });
  }
}
