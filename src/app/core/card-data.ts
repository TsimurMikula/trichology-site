// Общее для карточек товара из content/card.json: строки доверия и график курса.
// Подключается только карточкой и блоком курса (не стартовым кодом). Подстановки заполнены здесь.
import cardJson from '../../../content/card.json';
import type { Card } from '../../../domain/schema';
import { fillTexts, textVars } from '../../../domain/text';
import { delivery, site } from './site-data';

export const card = /* @__PURE__ */ fillTexts(
  cardJson as unknown as Card,
  /* @__PURE__ */ textVars(delivery, site.name),
);
