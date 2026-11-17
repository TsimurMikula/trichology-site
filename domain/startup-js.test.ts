import { describe, expect, it } from 'vitest';
import { startupScripts, withPreloads } from './startup-js';

const chunks: Record<string, string> = {
  'main-A.js': 'import{a}from"./chunk-core.js";import"./chunk-side.js";',
  'chunk-core.js': 'export const a=1;',
  'chunk-side.js': '',
  'chunk-route.js': 'import{a}from"./chunk-core.js";import{b}from"./chunk-list.js";',
  'chunk-list.js': 'import{c}from"./chunk-deep.js";export const b=2;',
  'chunk-deep.js': 'export const c=3;',
  'chunk-lazy.js': '',
  'chunk-texts.js': '',
};
const source = (file: string) => chunks[file] ?? '';

describe('startupScripts: JS, который страница грузит до гидратации', () => {
  it('скрипты из HTML и всё, что они импортируют статически, — даже без modulepreload (Angular ставит не больше 10)', () => {
    const html =
      '<script src="main-A.js" type="module"></script><link rel="modulepreload" href="chunk-route.js">';
    const { all, missing } = startupScripts(html, source);
    expect(all.sort()).toEqual(
      [
        'chunk-core.js',
        'chunk-deep.js',
        'chunk-list.js',
        'chunk-route.js',
        'chunk-side.js',
        'main-A.js',
      ].sort(),
    );
    expect(missing.sort()).toEqual([
      'chunk-core.js',
      'chunk-deep.js',
      'chunk-list.js',
      'chunk-side.js',
    ]);
  });

  it('ленивые куски (import("./…") — тексты карточек) не стартовые', () => {
    const lazyOnly = () => 'const t=()=>import("./chunk-texts.js");import("./chunk-lazy.js")';
    const { all } = startupScripts('<link rel="modulepreload" href="chunk-route.js">', lazyOnly);
    expect(all).toEqual(['chunk-route.js']);
  });

  it('адрес с «/» в начале — тот же файл', () => {
    const { all, missing } = startupScripts(
      '<script src="/chunk-core.js" type="module"></script><link rel="modulepreload" href="chunk-core.js">',
      source,
    );
    expect(all).toEqual(['chunk-core.js']);
    expect(missing).toEqual([]);
  });
});

describe('withPreloads: недостающие modulepreload — браузер качает их сразу, без цепочки запросов', () => {
  it('добавляет ссылки перед </body>', () => {
    expect(withPreloads('<body><p>x</p></body>', ['chunk-list.js', 'chunk-deep.js'])).toBe(
      '<body><p>x</p><link rel="modulepreload" href="chunk-list.js"><link rel="modulepreload" href="chunk-deep.js"></body>',
    );
  });

  it('нечего добавлять — HTML тот же', () => {
    expect(withPreloads('<body></body>', [])).toBe('<body></body>');
  });
});
