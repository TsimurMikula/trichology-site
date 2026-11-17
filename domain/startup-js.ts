// Стартовый JS страницы — для лимита размера и предзагрузки (scripts/finish-dist.mjs).
// Angular пишет в HTML не больше 10 modulepreload на маршрут: остальные куски, которые страница всё равно
// импортирует до гидратации, браузер находит цепочкой запросов, а замер по одному HTML их не видит (ADR 0009).

const listedIn = (html: string): string[] => [
  ...new Set([...html.matchAll(/(?:src|href)="\/?([^"]+\.js)"/g)].map((m) => m[1] ?? '')),
];

/** Статические импорты куска: `import{…}from"./x.js"`, `import"./x.js"`; `import("./x.js")` — ленивый, не считаем. */
const staticImports = (code: string): string[] =>
  [...code.matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g)].map((m) => m[1] ?? '');

/**
 * Скрипты, которые страница грузит до гидратации: из её HTML и всё, что они импортируют статически.
 * `missing` — те, что в HTML не названы (их браузер найдёт только цепочкой).
 */
export const startupScripts = (
  html: string,
  source: (file: string) => string,
): { all: string[]; missing: string[] } => {
  const listed = listedIn(html);
  const all = new Set(listed);
  const queue = [...listed];
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    for (const dep of staticImports(source(file))) {
      if (!all.has(dep)) {
        all.add(dep);
        queue.push(dep);
      }
    }
  }
  return { all: [...all], missing: [...all].filter((file) => !listed.includes(file)) };
};

/** Недостающие modulepreload — перед `</body>`, как ставит их Angular. */
export const withPreloads = (html: string, files: readonly string[]): string =>
  html.replace(
    '</body>',
    `${files.map((file) => `<link rel="modulepreload" href="${file}">`).join('')}</body>`,
  );
