// Товары из content/products.json (без текстов карточек — они в product-texts/, ADR 0009). Подключается страницами с товарами и сборкой.
// Форму проверяет validateContent (тесты и сборка), здесь только тип.
import productsJson from '../../../content/products.json';
import type { Product } from '../../../domain/schema';

export const products = productsJson as unknown as readonly Product[];
