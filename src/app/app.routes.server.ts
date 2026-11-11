import { RenderMode, type ServerRoute } from '@angular/ssr';
import { landings } from './core/landings-data';
import { products } from './core/products-data';

export const serverRoutes: ServerRoute[] = [
  {
    // Собираются все товары, включая скрытые: старые ссылки не ведут в 404
    path: 'tovar/:slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () => Promise.resolve(products.map((p) => ({ slug: p.slug }))),
  },
  {
    // Каждая витрина из landings.json — своя готовая страница (адрес из одного слова)
    path: ':slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () => Promise.resolve(landings.map((l) => ({ slug: l.path.slice(1) }))),
  },
  { path: '**', renderMode: RenderMode.Prerender },
];
