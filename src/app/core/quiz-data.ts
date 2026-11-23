// Подбор из content/quiz.json и флаги функций. Подключается только страницей /podbor (не в стартовом коде).
// Форму проверяет validateContent (тесты и сборка), здесь только тип.
import featuresJson from '../../../content/features.json';
import quizJson from '../../../content/quiz.json';
import type { Features, Quiz } from '../../../domain/schema';
import { fillTexts, textVars } from '../../../domain/text';
import { delivery, site } from './site-data';

/** «{shop}» в заголовках заполнен названием из `site.json` (N113). */
export const quiz = fillTexts(quizJson as unknown as Quiz, textVars(delivery, site.name));
export const features: Features = featuresJson;
