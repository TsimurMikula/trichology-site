import { Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catalogGroups, collectionTitle, collectionView } from '../../../../domain/collection';
import { breadcrumbJsonLd, itemListJsonLd } from '../../../../domain/jsonld';
import { Catalog as Products } from '../../core/catalog';
import { collections } from '../../core/collections-data';
import { Content } from '../../core/content';
import { Seo } from '../../core/seo';
import { Crumbs } from '../../ui/crumbs';
import { ProductBrowser } from '../../ui/product-browser';
import { QuizHint } from '../../ui/quiz-hint';

const PATH = '/tovary';

/** Каталог (/tovary): все товары по разделам со связанными фильтрами (N105); внизу — ссылки на подборки и бренды. */
@Component({
  selector: 'app-catalog',
  imports: [RouterLink, Crumbs, ProductBrowser, QuizHint],
  templateUrl: './catalog.html',
})
export class CatalogPage {
  private readonly content = inject(Content);
  private readonly products = inject(Products).products;
  protected readonly page = this.content.site.catalog;
  protected readonly payLine = this.content.payLine;
  /** «Подбор за 1 минуту»: `ot` — откуда начали подбор (не utm, N39). */
  protected readonly quizParams = { ot: 'tovary' };

  protected readonly crumbs = [
    { name: this.content.site.name, path: '/' },
    { name: this.page.h1, path: PATH },
  ];

  /** Все товары по группам — для разметки ItemList (поиск видит каталог целиком, без фильтров). */
  private readonly groups = computed(() =>
    catalogGroups(this.page.groups, collections, this.products),
  );

  /** Ссылки на подборки под товарами (разделы, задача, бренды) — только те, где есть товары. */
  protected readonly links = this.page.links.flatMap(({ title, paths }) => {
    const links = paths.flatMap((path) => {
      const found = collections.find((c) => c.path === path);
      return found && !collectionView(found, this.products, collections).empty
        ? [{ path, title: collectionTitle(found) }]
        : [];
    });
    return links.length > 0 ? [{ title, links }] : [];
  });

  constructor() {
    const seo = inject(Seo);
    effect(() => {
      seo.set({
        title: this.page.seo.title,
        description: this.page.seo.description,
        path: PATH,
        jsonLd: [
          breadcrumbJsonLd(this.content.site, this.crumbs),
          itemListJsonLd(
            this.content.site,
            this.groups().flatMap((g) =>
              g.products.map((p) => ({ name: p.name, path: `/tovar/${p.slug}` })),
            ),
          ),
        ],
      });
    });
  }
}
