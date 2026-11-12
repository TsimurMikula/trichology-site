// Проверка собранного сайта (dist): все ли страницы на месте, есть ли у них метаданные, закрыты ли от поиска
// ровно те, что нужно, и ведёт ли на каждую видимую страницу ссылка. Читает готовый HTML — без браузера.
import { absoluteUrl } from './jsonld';
import type { Site } from './schema';
import type { SitePage } from './sitemap';

/** Готовый HTML страниц: адрес → текст. Нет адреса — страница не собрана. */
export type BuiltPages = Readonly<Record<string, string>>;

export interface DistCheckInput {
  site: Pick<Site, 'domain'>;
  pages: readonly SitePage[];
  built: BuiltPages;
  /** Страницы, у которых метаданные не проверяем. */
  metaExempt?: readonly string[];
  /** Видимые страницы, на которые ссылок может не быть. */
  orphanExempt?: readonly string[];
}

const attrs = (tag: string): Record<string, string> =>
  Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m): [string, string] => [
      m[1] ?? '',
      m[2] ?? '',
    ]),
  );

const tagsOf = (html: string, name: string): Record<string, string>[] =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => attrs(m[0]));

const metaContent = (html: string, key: 'name' | 'property', value: string): string | undefined =>
  tagsOf(html, 'meta').find((meta) => meta[key] === value)?.['content'];

/** Адрес ссылки без параметров, якоря и «/» на конце; чужие и служебные ссылки — null. */
const internalPath = (href: string): string | null => {
  if (!href.startsWith('/') || href.startsWith('//')) return null;
  const path = (href.split(/[?#]/)[0] ?? '').replace(/\/+$/, '');
  return path === '' ? '/' : path;
};

const linksOf = (html: string): Set<string> =>
  new Set(
    tagsOf(html, 'a').flatMap((a) => {
      const path = a['href'] === undefined ? null : internalPath(a['href']);
      return path === null ? [] : [path];
    }),
  );

const jsonLdProblem = (html: string): string | null => {
  const blocks = [
    ...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
  ];
  if (blocks.length === 0) return 'нет JSON-LD';
  for (const [, body = ''] of blocks) {
    try {
      JSON.parse(body);
    } catch {
      return 'JSON-LD — не JSON';
    }
  }
  return null;
};

const metaErrors = (page: SitePage, html: string, site: Pick<Site, 'domain'>): string[] => {
  const errors: string[] = [];
  const title = /<title>([\s\S]*?)<\/title>/.exec(html)?.[1]?.trim();
  if (!title) errors.push(`${page.path}: нет title`);
  const canonical = tagsOf(html, 'link').find((link) => link['rel'] === 'canonical')?.['href'];
  if (canonical === undefined) errors.push(`${page.path}: нет canonical`);
  else if (canonical !== absoluteUrl(site, page.path)) {
    errors.push(`${page.path}: canonical «${canonical}» — нужен ${absoluteUrl(site, page.path)}`);
  }
  if (!metaContent(html, 'property', 'og:title')) errors.push(`${page.path}: нет Open Graph`);
  const problem = jsonLdProblem(html);
  if (problem) errors.push(`${page.path}: ${problem}`);
  return errors;
};

/** Подстановки вида «{delivery.price}», оставшиеся в видимом тексте и title (скрипты, JSON-LD и стили не в счёт). */
const unfilled = (html: string): string[] => {
  const visible = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g, '');
  return [...new Set([...visible.matchAll(/\{[a-zA-Z]+(?:\.[a-zA-Z]+)*\}/g)].map((m) => m[0]))];
};

/** Список нарушений; пустой — сайт собран правильно. */
export const checkDist = ({
  site,
  pages,
  built,
  metaExempt = [],
  orphanExempt = [],
}: DistCheckInput): string[] => {
  const errors: string[] = [];
  const linked = new Set<string>();
  for (const [path, html] of Object.entries(built)) {
    for (const target of linksOf(html)) {
      if (target !== path) linked.add(target);
    }
  }

  for (const page of pages) {
    const html = built[page.path];
    if (html === undefined) {
      errors.push(`${page.path}: страница не собрана`);
      continue;
    }
    if (!metaExempt.includes(page.path)) errors.push(...metaErrors(page, html, site));
    for (const placeholder of unfilled(html))
      errors.push(`${page.path}: не заполнено ${placeholder}`);

    const closed = /<meta[^>]*name="robots"[^>]*content="[^"]*noindex/.test(html);
    if (page.indexable && closed) errors.push(`${page.path}: закрыта от поиска, но в sitemap`);
    if (!page.indexable && !closed) errors.push(`${page.path}: должна быть noindex`);

    const needsLink = page.indexable && page.path !== '/' && !orphanExempt.includes(page.path);
    if (needsLink && !linked.has(page.path)) {
      errors.push(`${page.path}: нет входящих ссылок с других страниц`);
    }
  }
  return errors;
};
