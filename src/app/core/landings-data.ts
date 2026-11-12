// Витрины из content/landings.json. Подключается только страницей витрины, маршрутом и сборкой
// (не в стартовом коде). Подстановки «{delivery.price}» заполнены здесь. Форму проверяет validateContent.
import landingsJson from '../../../content/landings.json';
import type { Landing } from '../../../domain/schema';
import { fillTexts, textVars } from '../../../domain/text';
import { delivery } from './site-data';

export const landings = /* @__PURE__ */ fillTexts(
  landingsJson as unknown as readonly Landing[],
  /* @__PURE__ */ textVars(delivery),
);
