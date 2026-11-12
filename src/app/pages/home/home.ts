import { Component, afterNextRender, effect, inject, signal } from '@angular/core';
import { parseEntryParams } from '../../../../domain/entry';
import { IMAGE_SHAPES, imageUrl } from '../../../../domain/images';
import { organizationJsonLd } from '../../../../domain/jsonld';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { home } from '../../core/home-data';
import { Seo } from '../../core/seo';
import { BlockList } from '../../ui/blocks/block-list';

/** Картинка для соцсетей: фото первого экрана (intro, 4:5) или товара (hero, 3:2) — самый крупный файл. */
const shareImage = (catalog: Catalog): string | undefined => {
  const first = home.blocks[0];
  if (first?.type === 'intro' && first.photo) {
    return imageUrl(first.photo.src, IMAGE_SHAPES.portrait.widths.at(-1) ?? 960, 'jpg');
  }
  const photo = first?.type === 'hero' ? catalog.byId(first.productId)?.images[0] : undefined;
  return photo ? imageUrl(photo.src, IMAGE_SHAPES.product.widths.at(-1) ?? 1200, 'jpg') : undefined;
};

/** Главная: витрина из блоков `home.json`. */
@Component({
  selector: 'app-home',
  imports: [BlockList],
  template: `<main class="page">
    <app-block-list [blocks]="blocks" entry="/" [kol]="kol()" />
  </main>`,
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
      seo.set({
        title: home.seo.title,
        description: home.seo.description,
        path: '/',
        image: shareImage(catalog),
        jsonLd: [organizationJsonLd(site, site.contacts.phone)],
      });
    });
    afterNextRender(() => {
      this.kol.set(parseEntryParams(window.location.search).kol);
    });
  }
}
