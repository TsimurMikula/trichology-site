// Товары из content/products.json. Подключается только страницами товаров и сборкой (не в стартовом коде).
// Форму проверяет validateContent (тесты и сборка), здесь только тип.
import productsJson from '../../../content/products.json';
import type { Product } from '../../../domain/schema';

export const products = productsJson as unknown as readonly Product[];
