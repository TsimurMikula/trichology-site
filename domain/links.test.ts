import { describe, expect, it } from 'vitest';
import { splitLink } from './links';

describe('splitLink', () => {
  it('адрес без якоря — fragment нет', () => {
    expect(splitLink('/tovary')).toEqual({ path: '/tovary', fragment: undefined });
  });

  it('якорь отделяется от адреса — для routerLink и fragment', () => {
    expect(splitLink('/#kak-zakazat')).toEqual({ path: '/', fragment: 'kak-zakazat' });
    expect(splitLink('/_bloki#voprosy')).toEqual({ path: '/_bloki', fragment: 'voprosy' });
  });
});
