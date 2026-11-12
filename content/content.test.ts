import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateContent, type ContentInput } from '../domain/content.ts';

const read = (name: string): unknown => JSON.parse(readFileSync(`content/${name}.json`, 'utf8'));

describe('настоящий content/', () => {
  it('проходит validateContent (ошибка в данных роняет сборку)', () => {
    const content = {
      products: read('products'),
      site: read('site'),
      delivery: read('delivery'),
      promos: read('promos'),
      messages: read('messages'),
      features: read('features'),
      landings: read('landings'),
      collections: read('collections'),
      home: read('home'),
      pages: read('pages'),
      analytics: read('analytics'),
    } as ContentInput;
    expect(validateContent(content)).toEqual([]);
  });
});
