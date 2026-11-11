// Витрины из content/landings.json. Подключается только страницей витрины, маршрутом и сборкой
// (не в стартовом коде). Форму проверяет validateContent.
import landingsJson from '../../../content/landings.json';
import type { Landing } from '../../../domain/schema';

export const landings = landingsJson as unknown as readonly Landing[];
