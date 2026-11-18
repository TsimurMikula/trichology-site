// Фильтры каталога из content/facets.json (N105). Подключается только сеткой с фильтрами (`ui/product-browser`) —
// не в стартовом коде страниц без неё. Форму проверяет validateContent.
import facetsJson from '../../../content/facets.json';
import type { Facet } from '../../../domain/schema';

/** JSON знает `type` как string[]; форма проверена validateContent (как у подборок). */
export const facets = facetsJson as unknown as readonly Facet[];
