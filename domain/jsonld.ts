// Микроразметка schema.org (JSON-LD) для карточки: Product + Offer и BreadcrumbList.
import { imageUrl } from './images';
import { toKopecks } from './pricing';
import type { Product, Site } from './schema';

export interface Crumb {
  name: string;
  /** Путь от корня сайта: «/», «/dlya-rosta». */
  path: string;
}

export const absoluteUrl = (site: Pick<Site, 'domain'>, path: string): string =>
  `${site.domain}${path === '/' ? '' : path}`;

export const breadcrumbJsonLd = (site: Pick<Site, 'domain'>, crumbs: readonly Crumb[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map((crumb, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: crumb.name,
    item: absoluteUrl(site, crumb.path),
  })),
});

/** `description` — описание страницы: у карточки — из её текстов (ADR 0009), у витрины — своё. */
export const productJsonLd = (
  product: Product,
  site: Pick<Site, 'domain'>,
  path: string,
  description: string,
) => ({
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: product.name,
  description,
  sku: product.id,
  brand: { '@type': 'Brand', name: product.brand },
  image: product.images.map((image) => absoluteUrl(site, imageUrl(image.src, 1200, 'jpg'))),
  offers: {
    '@type': 'Offer',
    url: absoluteUrl(site, path),
    priceCurrency: 'BYN',
    price: (toKopecks(product.price) / 100).toFixed(2),
    availability:
      product.visible && product.inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
  },
});

export const itemListJsonLd = (site: Pick<Site, 'domain'>, items: readonly Crumb[]) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  itemListElement: items.map((item, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: item.name,
    url: absoluteUrl(site, item.path),
  })),
});

/** Магазин для главной (Organization). Телефон — только если он заполнен в `site.json`. */
export const organizationJsonLd = (site: Pick<Site, 'domain' | 'name'>, phone: string) => ({
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: site.name,
  url: site.domain,
  ...(phone === '' ? {} : { telephone: phone }),
});
