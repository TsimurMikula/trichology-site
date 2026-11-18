/**
 * Акцент на товарах (N107): `site.json → featured`. Включён (1) — блок «Рекомендуем» на главной,
 * метка на карточках в каталоге и подборе, эти товары первыми в каталоге. Выключен (0) — пусто: всё как у всех.
 */
export const featuredIds = (featured: {
  on: number;
  productIds: readonly string[];
}): ReadonlySet<string> => new Set(featured.on === 1 ? featured.productIds : []);

/** Товары акцента — вперёд; порядок внутри обеих частей не меняется. */
export const featuredFirst = <T extends { id: string }>(
  items: readonly T[],
  ids: ReadonlySet<string>,
): T[] =>
  ids.size === 0
    ? [...items]
    : [...items.filter((p) => ids.has(p.id)), ...items.filter((p) => !ids.has(p.id))];
