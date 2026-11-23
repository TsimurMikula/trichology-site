// Подборки из content/collections.json. Подключается только страницей подборки, маршрутом и сборкой
// (не в стартовом коде). Подстановки «{delivery.price}» заполнены здесь. Форму проверяет validateContent.
import collectionsJson from '../../../content/collections.json';
import type { Collection } from '../../../domain/schema';
import { fillTexts, textVars } from '../../../domain/text';
import { delivery, site } from './site-data';

export const collections = /* @__PURE__ */ fillTexts(
  collectionsJson as unknown as readonly Collection[],
  /* @__PURE__ */ textVars(delivery, site.name),
);
