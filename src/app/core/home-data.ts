// Главная из content/home.json. Подключается только страницей главной (не в стартовом коде). Подстановки «{delivery.price}» заполнены здесь. Форму проверяет validateContent.
import homeJson from '../../../content/home.json';
import type { Home } from '../../../domain/schema';
import { fillTexts, textVars } from '../../../domain/text';
import { delivery, site } from './site-data';

export const home = /* @__PURE__ */ fillTexts(
  homeJson as unknown as Home,
  /* @__PURE__ */ textVars(delivery, site.name),
);
