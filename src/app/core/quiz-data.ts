// Подбор из content/quiz.json и флаги функций. Подключается только страницей /podbor (не в стартовом коде).
// Форму проверяет validateContent (тесты и сборка), здесь только тип.
import featuresJson from '../../../content/features.json';
import quizJson from '../../../content/quiz.json';
import type { Features, Quiz } from '../../../domain/schema';

export const quiz = quizJson as unknown as Quiz;
export const features: Features = featuresJson;
