// Страницы из блоков: витрины под рекламу (content/landings.json) и служебные (content/pages.json) — схема одна.
// Подключается только страницей, маршрутом и сборкой (не в стартовом коде). Подстановки «{delivery.price}» заполнены здесь.
// Форму проверяет validateContent.
import landingsJson from '../../../content/landings.json';
import pagesJson from '../../../content/pages.json';
import type { Page } from '../../../domain/schema';
import { fillTexts, textVars } from '../../../domain/text';
import { delivery, site } from './site-data';

export const pages = /* @__PURE__ */ fillTexts(
  [...landingsJson, ...pagesJson] as unknown as readonly Page[],
  /* @__PURE__ */ textVars(delivery, site.name),
);
