// Статика и 404. Cloudflare сам 404 не отдаёт (`not_found_handling: "none"`): правила `_headers` выбирают
// по адресу, не по коду ответа, и 404 на `/*.js` получал бы «immutable на год». Сразу после выкладки
// часть новых файлов несколько секунд отвечает 404 (старая и новая версия сайта рядом) — браузер запомнил бы
// «файла нет» на год, и страница не работала бы у покупателя до очистки кэша (N106).

import { isFilteredAddress } from '../../domain/facets';

/** Что нужно от привязки ASSETS: только `fetch`. */
export interface Assets {
  fetch: (input: Request | string) => Promise<Response>;
}

/** Адрес файла (есть расширение): .js, .css, картинка, шрифт — не страница. */
const isFile = (pathname: string): boolean => /\.[a-z0-9]+$/i.test(pathname);

/**
 * Отдать статику: файл есть — как есть (кэш из `_headers`); нет — 404 с `no-store`.
 * Страницу, которой нет, показываем нашей страницей 404 (`/404` → 404/index.html).
 */
export const serveStatic = async (request: Request, assets: Assets): Promise<Response> => {
  const found = await assets.fetch(request);
  const { pathname, search } = new URL(request.url);
  if (found.status !== 404) {
    if (!isFilteredAddress(pathname + search)) return found;
    const closed = new Response(found.body, found);
    closed.headers.set('X-Robots-Tag', 'noindex, follow');
    return closed;
  }
  if (isFile(pathname)) {
    return new Response('Not found', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }
  const page = await assets.fetch(new URL('/404', request.url).toString());
  return new Response(page.body, {
    status: 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
};
