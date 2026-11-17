import { Component, afterNextRender, computed, effect, inject, input, signal } from '@angular/core';
import { parseEntryParams } from '../../../../domain/entry';
import { imageUrl } from '../../../../domain/images';
import { breadcrumbJsonLd, productJsonLd } from '../../../../domain/jsonld';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { pages } from '../../core/pages-data';
import { Seo } from '../../core/seo';
import { BlockList } from '../../ui/blocks/block-list';
import { Crumbs } from '../../ui/crumbs';

/**
 * Страница из блоков: витрина под рекламу (/minoksidil, /boroda) или служебная (/dostavka-oplata, /kontakty, /_bloki).
 * Есть поле h1 — крошки, заголовок и BreadcrumbList; первый блок hero — заголовок в нём, Product JSON-LD и `?kol=`.
 */
@Component({
  selector: 'app-page',
  imports: [BlockList, Crumbs],
  // Витрина с первым экраном-товаром — во всю ширину, как карточка (N61); остальные страницы — узкие
  template: `<main class="page" [class.narrow]="!heroFirst()">
    @if (page().h1; as h1) {
      <app-crumbs [items]="crumbs()" />
      <h1>{{ h1 }}</h1>
    }
    <app-block-list [blocks]="page().blocks" [entry]="path()" [kol]="kol()" />
  </main>`,
})
export class Page {
  private readonly catalog = inject(Catalog);
  private readonly site = inject(Content).site;

  /** Адрес из маршрута `/:slug`. */
  readonly slug = input.required<string>();

  protected readonly path = computed(() => `/${this.slug()}`);
  protected readonly page = computed(() => {
    const found = pages.find((p) => p.path === this.path());
    if (!found) throw new Error(`Нет страницы «${this.path()}»`);
    return found;
  });
  protected readonly heroFirst = computed(() => this.page().blocks[0]?.type === 'hero');
  protected readonly crumbs = computed(() => [
    { name: this.site.name, path: '/' },
    { name: this.page().h1 ?? '', path: this.path() },
  ]);

  /** Фасовка из `?kol=`: читается после показа (пререндер не знает адреса). */
  protected readonly kol = signal<number | null>(null);

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      const { blocks, h1, noindex, seo: meta } = this.page();
      const first = blocks[0];
      const heroProduct = first?.type === 'hero' ? this.catalog.byId(first.productId) : undefined;
      const photo = heroProduct?.images[0];
      seo.set({
        title: meta.title,
        description: meta.description,
        path: this.path(),
        noindex,
        image: photo ? imageUrl(photo.src, 1200, 'jpg') : undefined,
        jsonLd: [
          ...(h1 === undefined ? [] : [breadcrumbJsonLd(this.site, this.crumbs())]),
          ...(heroProduct
            ? [productJsonLd(heroProduct, this.site, this.path(), meta.description)]
            : []),
        ],
      });
    });
    afterNextRender(() => {
      this.kol.set(parseEntryParams(window.location.search).kol);
    });
  }
}
