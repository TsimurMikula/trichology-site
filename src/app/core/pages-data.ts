// Служебные страницы из content/pages.json (доставка, возврат, политика, контакты). Форму проверяет validateContent.
import pagesJson from '../../../content/pages.json';
import type { InfoPage } from '../../../domain/schema';

export const infoPages = pagesJson as unknown as readonly InfoPage[];
