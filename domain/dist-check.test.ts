import { describe, expect, it } from 'vitest';
import { checkDist, type BuiltPages } from './dist-check';
import type { SitePage } from './sitemap';

const site = { domain: 'https://example.by' };

interface Opts {
  noindex?: boolean;
  title?: string;
  canonical?: string | null;
  og?: boolean;
  ld?: string | null;
  links?: string[];
}

const html = (path: string, o: Opts = {}): string => {
  const canonical =
    o.canonical === null
      ? ''
      : `<link rel="canonical" href="${o.canonical ?? `https://example.by${path === '/' ? '' : path}`}">`;
  const ld =
    o.ld === null
      ? ''
      : `<script type="application/ld+json">${o.ld ?? '{"@type":"BreadcrumbList"}'}</script>`;
  return `<html><head><title>${o.title ?? 'Страница'}</title>${canonical}
    ${o.og === false ? '' : '<meta property="og:title" content="Страница">'}
    ${o.noindex === true ? '<meta name="robots" content="noindex, follow">' : ''}${ld}</head>
    <body>${(o.links ?? []).map((l) => `<a href="${l}">x</a>`).join('')}</body></html>`;
};

const pages: SitePage[] = [
  { path: '/', kind: 'home', indexable: true },
  { path: '/a', kind: 'collection', indexable: true },
  { path: '/b', kind: 'collection', indexable: false },
];

const full = (override: Record<string, string> = {}): Record<string, string> => ({
  '/': html('/', { links: ['/a', '/b?x=1'] }),
  '/a': html('/a', { links: ['/'] }),
  '/b': html('/b', { noindex: true, links: ['/'] }),
  ...override,
});

const run = (built: BuiltPages, extra: { metaExempt?: string[]; orphanExempt?: string[] } = {}) =>
  checkDist({ site, pages, built, metaExempt: ['/'], ...extra });

describe('checkDist', () => {
  it('собранный сайт без нарушений проходит', () => {
    expect(run(full())).toEqual([]);
  });

  it('страница не собрана', () => {
    const built = full();
    delete built['/a'];
    expect(run(built)).toContainEqual(expect.stringContaining('/a: страница не собрана'));
  });

  it('нет title, canonical, Open Graph или JSON-LD', () => {
    const errors = run(
      full({
        '/a': html('/a', { title: '', canonical: null, og: false, ld: null, links: ['/'] }),
      }),
    );
    for (const what of ['title', 'canonical', 'Open Graph', 'JSON-LD']) {
      expect(errors.join('\n'), what).toContain(`/a: нет ${what}`);
    }
  });

  it('canonical должен быть абсолютным адресом этой страницы', () => {
    const errors = run(full({ '/a': html('/a', { canonical: '/a?kol=3', links: ['/'] }) }));
    expect(errors.join('\n')).toContain('/a: canonical');
  });

  it('JSON-LD должен быть корректным JSON', () => {
    const errors = run(full({ '/a': html('/a', { ld: '{oops', links: ['/'] }) }));
    expect(errors.join('\n')).toContain('/a: JSON-LD');
  });

  it('индексируемая страница не должна быть закрыта, закрытая — должна', () => {
    const errors = run(
      full({
        '/a': html('/a', { noindex: true, links: ['/'] }),
        '/b': html('/b', { links: ['/a'] }),
      }),
    );
    expect(errors).toContainEqual(expect.stringContaining('/a: закрыта от поиска, но в sitemap'));
    expect(errors).toContainEqual(expect.stringContaining('/b: должна быть noindex'));
  });

  it('видимая страница без входящих ссылок (с других страниц)', () => {
    const errors = run(full({ '/': html('/', { links: [] }) }));
    expect(errors).toContainEqual(expect.stringContaining('/a: нет входящих ссылок'));
  });

  it('ссылка на себя не считается; параметры, якорь и «/» на конце не мешают', () => {
    const lonely = run(
      full({ '/a': html('/a', { links: ['/a'] }), '/': html('/', { links: [] }) }),
    );
    expect(lonely.join('\n')).toContain('/a: нет входящих ссылок');
    const ok = run(full({ '/': html('/', { links: ['/a/?promo=X#top'] }) }));
    expect(ok).toEqual([]);
  });

  it('закрытым страницам входящие ссылки не нужны; исключения задаются', () => {
    const built = full({ '/': html('/', { links: ['/a'] }), '/a': html('/a', { links: [] }) });
    expect(run(built)).toEqual([]); // /b закрыта
    const onlyHome = full({ '/': html('/', { links: [] }) });
    expect(run(onlyHome, { orphanExempt: ['/a'] })).toEqual([]);
  });

  it('главная: проверка метаданных можно отключить, ссылки на неё не нужны', () => {
    const built = full({
      '/': html('/', { title: '', canonical: null, og: false, ld: null, links: ['/a'] }),
    });
    expect(run(built)).toEqual([]);
    expect(run(built, { metaExempt: [] }).length).toBeGreaterThan(0);
  });

  it('незаполненная подстановка в тексте или в title — нарушение', () => {
    const built = full({
      '/a': html('/a', { title: 'Доставка {delivery.price} BYN', links: ['/'] }).replace(
        '<body>',
        '<body><p>Обычно {delivery.daysMin} дня</p>',
      ),
    });
    const errors = run(built);
    expect(errors).toContainEqual(expect.stringContaining('/a: не заполнено {delivery.price}'));
    expect(errors).toContainEqual(expect.stringContaining('/a: не заполнено {delivery.daysMin}'));
  });

  it('фигурные скобки в скриптах, JSON-LD и стилях — не подстановки', () => {
    const built = full({
      '/a': html('/a', { ld: '{"@type":"Product","name":"{x.y}"}', links: ['/'] }).replace(
        '<body>',
        '<body><style>.a{color:red}</style><script>var a={b:1};"{site.name}"</script>',
      ),
    });
    expect(run(built)).toEqual([]);
  });
});
