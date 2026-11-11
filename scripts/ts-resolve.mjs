// Подключение: node --import ./scripts/ts-resolve.mjs scripts/<имя>.ts
// Файлы domain/ импортируют друг друга без расширения (так нужно сборке сайта); Node без этой подсказки их не находит.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('.') && !/\.\w+$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});
