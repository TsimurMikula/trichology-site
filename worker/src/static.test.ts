import { describe, expect, it } from 'vitest';
import { serveStatic } from './static';

/** Статика как у Cloudflare с not_found_handling: "none": есть файл — 200, нет — пустой 404. */
const assets = (files: Record<string, string>) => ({
  fetch: (input: Request | string) => {
    const { pathname } = new URL(typeof input === 'string' ? input : input.url);
    const body = files[pathname];
    return Promise.resolve(
      body === undefined
        ? new Response(null, { status: 404 })
        : new Response(body, {
            headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
          }),
    );
  },
});

const site = assets({
  '/': 'главная',
  '/tovary': 'каталог',
  '/chunk-AbCdEf12.js': 'код',
  '/404': '<h1>Страница не найдена</h1>',
});
const get = (path: string) => serveStatic(new Request(`https://gustota.by${path}`), site);

describe('serveStatic — статика и 404 (кэш 404 не «замораживает» файл после выкладки)', () => {
  it('файл есть — отдаём как есть, с долгим кэшем из _headers', async () => {
    const response = await get('/chunk-AbCdEf12.js');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('код');
  });

  it('нет файла .js / .css / картинки — 404 без кэша: через секунды после выкладки он появится', async () => {
    for (const path of ['/chunk-Zz9Yy8Xx.js', '/styles-Zz9Yy8Xx.css', '/img/net.avif']) {
      const response = await get(path);
      expect(response.status, path).toBe(404);
      expect(response.headers.get('Cache-Control'), path).toBe('no-store');
    }
  });

  it('нет страницы — наша страница 404 с кодом 404, без кэша', async () => {
    const response = await get('/net-takoj-stranicy');
    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Type')).toContain('text/html');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.text()).toContain('Страница не найдена');
  });
});

describe('serveStatic — адреса с фильтром или порядком закрыты от поиска (N127)', () => {
  it('каталог и главная с параметром фильтра — X-Robots-Tag: noindex, follow', async () => {
    for (const path of ['/tovary?tip=shampuni', '/?sort=deshevle']) {
      const response = await get(path);
      expect(response.status, path).toBe(200);
      expect(response.headers.get('X-Robots-Tag'), path).toBe('noindex, follow');
    }
  });

  it('без фильтра и с метками рекламы — заголовка нет', async () => {
    for (const path of ['/', '/tovary', '/tovary?utm_source=ig']) {
      expect((await get(path)).headers.get('X-Robots-Tag'), path).toBeNull();
    }
  });
});
