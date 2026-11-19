import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { collectionView } from '../../../../domain/collection';
import { breadcrumbJsonLd, itemListJsonLd } from '../../../../domain/jsonld';
import type { BlockOf } from '../../../../domain/schema';
import { Catalog } from '../../core/catalog';
import { collections } from '../../core/collections-data';
import { Content } from '../../core/content';
import { ScrollRestore } from '../../core/scroll-restore';
import { Seo } from '../../core/seo';
import { FaqBlock } from '../../ui/blocks/faq';
import { TextBlock } from '../../ui/blocks/text';
import { Crumbs } from '../../ui/crumbs';
import { ProductCard } from '../../ui/product-card';
import { QuizHint } from '../../ui/quiz-hint';

/** Подборка (/protiv-vypadeniya/syvorotki): один шаблон для всех, данные — `collections.json`. */
@Component({
  selector: 'app-collection',
  imports: [RouterLink, Crumbs, FaqBlock, ProductCard, QuizHint, TextBlock],
  templateUrl: './collection.html',
})
export class CollectionPage {
  /** Части адреса из маршрута: `/:slug` или `/:slug/:sub`. */
  readonly slug = input.required<string>();
  readonly sub = input<string>();

  private readonly catalog = inject(Catalog);
  private readonly content = inject(Content);
  private readonly site = this.content.site;
  protected readonly payLine = this.content.payLine;

  protected readonly path = computed(() =>
    this.sub() === undefined ? `/${this.slug()}` : `/${this.slug()}/${this.sub() ?? ''}`,
  );
  /** Плитка подбора: `ot` — адрес подборки без «/» (не utm, N39). */
  protected readonly quizFrom = computed(() => this.path().replace(/^\//, ''));
  protected readonly collection = computed(() => {
    const found = collections.find((c) => c.path === this.path());
    if (!found) throw new Error(`Нет подборки «${this.path()}»`);
    return found;
  });
  protected readonly view = computed(() =>
    collectionView(this.collection(), this.catalog.products, collections),
  );

  protected readonly crumbs = computed(() => {
    const { parent, h1, path } = this.collection();
    const up = collections.find((c) => c.path === parent);
    return [
      { name: this.site.name, path: '/' },
      ...(up ? [{ name: up.h1, path: up.path }] : []),
      { name: h1, path },
    ];
  });
  protected readonly textBlock = computed<BlockOf<'text'> | null>(() => {
    const { text } = this.collection();
    return text === undefined ? null : { type: 'text', text };
  });
  protected readonly faqBlock = computed<BlockOf<'faq'> | null>(() => {
    const { faq } = this.collection();
    return faq.length > 0 ? { type: 'faq', items: faq } : null;
  });

  constructor() {
    inject(ScrollRestore); // «Назад» к товару из подборки — без мелькания подвала (N108)
    const seo = inject(Seo);
    effect(() => {
      const { seo: meta } = this.collection();
      seo.set({
        title: meta.title,
        description: meta.description,
        path: this.path(),
        noindex: this.view().noindex,
        jsonLd: [
          breadcrumbJsonLd(this.site, this.crumbs()),
          itemListJsonLd(
            this.site,
            this.view().products.map((p) => ({ name: p.name, path: `/tovar/${p.slug}` })),
          ),
        ],
      });
    });
  }
}
