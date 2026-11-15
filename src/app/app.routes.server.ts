import { RenderMode, type ServerRoute } from '@angular/ssr';
import { collections } from './core/collections-data';
import { pages } from './core/pages-data';
import { products } from './core/products-data';
import { features, quiz } from './core/quiz-data';
import { entryAnswers } from '../../domain/quiz';

export const serverRoutes: ServerRoute[] = [
  {
    // Собираются все товары, включая скрытые: старые ссылки не ведут в 404
    path: 'tovar/:slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () => Promise.resolve(products.map((p) => ({ slug: p.slug }))),
  },
  {
    // Подбор по чипу: готовая страница под каждый видимый ответ вопроса 1 — вопрос 2 без ожидания скрипта (N62)
    path: 'podbor/:cel',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () => Promise.resolve(entryAnswers(quiz, features).map((cel) => ({ cel }))),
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
    // Каждая страница из блоков и подборка первого уровня — своя готовая страница (адрес из одного слова)
    path: ':slug',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () =>
      Promise.resolve(
        [...pages, ...collections.filter((c) => c.parent === undefined)].map((page) => ({
          slug: page.path.slice(1),
        })),
      ),
  },
  { path: '**', renderMode: RenderMode.Prerender },
];
