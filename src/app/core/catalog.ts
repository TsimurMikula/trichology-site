import { Injectable } from '@angular/core';
import { products } from './products-data';

/** Товары. Отдельно от `Content`, чтобы список товаров не попадал в стартовый код сайта. */
@Injectable({ providedIn: 'root' })
export class Catalog {
  readonly products = products;

  bySlug(slug: string) {
    return products.find((p) => p.slug === slug);
  }

  byId(id: string) {
    return products.find((p) => p.id === id);
  }
}
