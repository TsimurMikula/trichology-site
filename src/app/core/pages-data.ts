// Служебные страницы из content/pages.json (доставка, возврат, политика, контакты). Подстановки «{delivery.price}» заполнены здесь. Форму проверяет validateContent.
import pagesJson from '../../../content/pages.json';
import type { InfoPage } from '../../../domain/schema';
import { fillTexts, textVars } from '../../../domain/text';
import { delivery } from './site-data';

export const infoPages = /* @__PURE__ */ fillTexts(
  pagesJson as unknown as readonly InfoPage[],
  /* @__PURE__ */ textVars(delivery),
);
