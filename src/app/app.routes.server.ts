import { RenderMode, type ServerRoute } from '@angular/ssr';
import { collections } from './core/collections-data';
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
    // Подборка второго уровня: /protiv-vypadeniya/syvorotki
    path: ':slug/:sub',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () =>
      Promise.resolve(
        collections
          .filter((c) => c.parent !== undefined)
          .map((c) => {
            const [slug = '', sub = ''] = c.path.slice(1).split('/');
            return { slug, sub };
          }),
      ),
  },
  {
    // Каждая витрина и подборка первого уровня — своя готовая страница (адрес из одного слова) из landings.json — своя готовая страница (адрес из одного слова)
    path: ':slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () =>
      Promise.resolve(
        [...landings, ...collections.filter((c) => c.parent === undefined)].map((page) => ({
          slug: page.path.slice(1),
        })),
      ),
  },
  { path: '**', renderMode: RenderMode.Prerender },
];
