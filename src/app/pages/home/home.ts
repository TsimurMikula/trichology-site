import { Component, afterNextRender, effect, inject, signal } from '@angular/core';
import { parseEntryParams } from '../../../../domain/entry';
import { imageUrl } from '../../../../domain/images';
import { organizationJsonLd } from '../../../../domain/jsonld';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { home } from '../../core/home-data';
import { Seo } from '../../core/seo';
import { BlockList } from '../../ui/blocks/block-list';

/** Главная: витрина из блоков `home.json`. */
@Component({
  selector: 'app-home',
  imports: [BlockList],
  template: `<main class="page">
    <app-block-list [blocks]="blocks" entry="/" [kol]="kol()" />
  </main>`,
  styleUrl: '../landing/landing.css',
})
export class Home {
  protected readonly blocks = home.blocks;
  /** Фасовка из `?kol=`: читается после показа (пререндер не знает адреса). */
  protected readonly kol = signal<number | null>(null);

  constructor() {
    const seo = inject(Seo);
    const catalog = inject(Catalog);
    const site = inject(Content).site;
    effect(() => {
      const hero = home.blocks.find((block) => block.type === 'hero');
      const photo = hero ? catalog.byId(hero.productId)?.images[0] : undefined;
      seo.set({
        title: home.seo.title,
        description: home.seo.description,
        path: '/',
        image: photo ? imageUrl(photo.src, 1200, 'jpg') : undefined,
        jsonLd: [organizationJsonLd(site, site.contacts.phone)],
      });
    });
    afterNextRender(() => {
      this.kol.set(parseEntryParams(window.location.search).kol);
    });
  }
}
