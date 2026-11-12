import { describe, expect, it } from 'vitest';
import { headerKind, splitLink } from './links';

describe('splitLink', () => {
  it('адрес без якоря — fragment нет', () => {
    expect(splitLink('/tovary')).toEqual({ path: '/tovary', fragment: undefined });
  });

  it('якорь отделяется от адреса — для routerLink и fragment', () => {
    expect(splitLink('/#kak-zakazat')).toEqual({ path: '/', fragment: 'kak-zakazat' });
    expect(splitLink('/_bloki#voprosy')).toEqual({ path: '/_bloki', fragment: 'voprosy' });
  });
});

describe('headerKind — какая шапка на странице', () => {
  it('оформление заказа: без меню и без кнопки подбора — ничто не уводит с формы', () => {
    expect(headerKind('/zakaz')).toBe('checkout');
    expect(headerKind('/zakaz?tovar=lotion-x-100&kol=3')).toBe('checkout');
    expect(headerKind('/spasibo#itog')).toBe('checkout');
  });

  it('карточка товара: кнопка подбора контурная — главная там «Заказать»', () => {
    expect(headerKind('/tovar/losyon')).toBe('product');
    expect(headerKind('/tovar/losyon?kol=6')).toBe('product');
  });

  it('остальные страницы — полная шапка', () => {
    expect(headerKind('/')).toBe('full');
    expect(headerKind('/tovary')).toBe('full');
    expect(headerKind('/zakazy')).toBe('full');
    expect(headerKind('/podbor?cel=rost')).toBe('full');
  });
});
