// Главная из content/home.json. Подключается только страницей главной (не в стартовом коде). Форму проверяет validateContent.
import homeJson from '../../../content/home.json';
import type { Home } from '../../../domain/schema';

export const home = homeJson as unknown as Home;
