import { Component, afterNextRender, computed, effect, inject, input, signal } from '@angular/core';
import { parseEntryParams } from '../../../../domain/entry';
import { productJsonLd } from '../../../../domain/jsonld';
import { imageUrl } from '../../../../domain/images';
import type { Product } from '../../../../domain/schema';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { landings } from '../../core/landings-data';
import { Seo } from '../../core/seo';
import { ConsultantBlock } from '../../ui/blocks/consultant';
import { FaqBlock } from '../../ui/blocks/faq';
import { HeroBlock } from '../../ui/blocks/hero';
import { ProductsBlock } from '../../ui/blocks/products';
import { StepsBlock } from '../../ui/blocks/steps';
import { TextBlock } from '../../ui/blocks/text';
import { TimelineBlock } from '../../ui/blocks/timeline';
import { WhyBlock } from '../../ui/blocks/why';

/** Посадочная под рекламу (/minoksidil, /boroda): страница собрана из блоков `landings.json`. */
@Component({
  selector: 'app-landing',
  imports: [
    ConsultantBlock,
    FaqBlock,
    HeroBlock,
    ProductsBlock,
    StepsBlock,
    TextBlock,
    TimelineBlock,
    WhyBlock,
  ],
  templateUrl: './landing.html',
  styleUrl: './landing.css',
})
export class Landing {
  private readonly catalog = inject(Catalog);

  /** Адрес из маршрута `/:slug`. */
  readonly slug = input.required<string>();

  protected readonly path = computed(() => `/${this.slug()}`);
  protected readonly landing = computed(() => {
    const found = landings.find((l) => l.path === this.path());
    if (!found) throw new Error(`Нет витрины «${this.path()}»`);
    return found;
  });

  /** Фасовка из `?kol=`: читается после показа (пререндер не знает адреса). */
  protected readonly kol = signal<number | null>(null);

  constructor() {
    const seo = inject(Seo);
    const site = inject(Content).site;
    effect(() => {
      const { blocks, seo: meta } = this.landing();
      const hero = blocks.find((block) => block.type === 'hero');
      const heroProduct = hero ? this.product(hero.productId) : undefined;
      const photo = heroProduct?.images[0];
      seo.set({
        title: meta.title,
        description: meta.description,
        path: this.path(),
        image: photo ? imageUrl(photo.src, 1200, 'jpg') : undefined,
        jsonLd: heroProduct ? [productJsonLd(heroProduct, site, this.path())] : [],
      });
    });
    afterNextRender(() => {
      this.kol.set(parseEntryParams(window.location.search).kol);
    });
  }

  protected product(id: string): Product {
    const found = this.catalog.byId(id);
    if (!found) throw new Error(`Нет товара «${id}»`);
    return found;
  }

  protected products(ids: readonly string[]): Product[] {
    return ids.map((id) => this.product(id));
  }
}
