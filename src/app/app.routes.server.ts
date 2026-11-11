import { RenderMode, type ServerRoute } from '@angular/ssr';
import { products } from './core/products-data';

export const serverRoutes: ServerRoute[] = [
  {
    // Собираются все товары, включая скрытые: старые ссылки не ведут в 404
    path: 'tovar/:slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () => Promise.resolve(products.map((p) => ({ slug: p.slug }))),
  },
  { path: '**', renderMode: RenderMode.Prerender },
];
