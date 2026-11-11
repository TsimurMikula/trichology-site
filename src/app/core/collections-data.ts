// Подборки из content/collections.json. Подключается только страницей подборки, маршрутом и сборкой
// (не в стартовом коде). Форму проверяет validateContent.
import collectionsJson from '../../../content/collections.json';
import type { Collection } from '../../../domain/schema';

export const collections = collectionsJson as unknown as readonly Collection[];
