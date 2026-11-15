import { describe, expect, it } from 'vitest';
import {
  ENTRY_TTL_MS,
  LINK_PARAMS,
  mergeEntry,
  parseEntryParams,
  pickCookies,
  quizHref,
  type StoredEntry,
} from './entry';

describe('parseEntryParams', () => {
  it('utm_* и метки кликов → источник заказа', () => {
    const { marks } = parseEntryParams(
      '?utm_source=instagram&utm_medium=reels&utm_campaign=osen&utm_term=lotion&utm_content=v2&fbclid=AbC123&ttclid=T1&yclid=Y1',
    );
    expect(marks).toEqual({
      source: 'instagram',
      medium: 'reels',
      campaign: 'osen',
      term: 'lotion',
      content: 'v2',
      fbclid: 'AbC123',
      ttclid: 'T1',
      yclid: 'Y1',
    });
  });

  it('kol — целое число штук; остальное — null', () => {
    expect(parseEntryParams('?kol=6').kol).toBe(6);
    expect(parseEntryParams('kol=3').kol).toBe(3);
    for (const bad of ['?kol=abc', '?kol=0', '?kol=-2', '?kol=2.5', '?kol=', '?kol=1000', '']) {
      expect(parseEntryParams(bad).kol).toBeNull();
    }
  });

  it('promo — в верхнем регистре; неверный вид кода отбрасывается', () => {
    expect(parseEntryParams('?promo=anna10').promo).toBe('ANNA10');
    expect(parseEntryParams('?promo=%20Anna10%20').promo).toBe('ANNA10');
    for (const bad of [
      '?promo=a',
      '?promo=<script>',
      '?promo=ANNA-10',
      '?promo=',
      '?promo=' + 'A'.repeat(21),
    ]) {
      expect(parseEntryParams(bad).promo).toBeNull();
    }
  });

  it('чужие параметры игнорируются, пустые и повторы не мешают', () => {
    const result = parseEntryParams('?x=1&utm_source=&utm_medium=cpc&utm_medium=other&cel=rost');
    expect(result.marks).toEqual({ medium: 'cpc' });
    expect(result.kol).toBeNull();
    expect(result.promo).toBeNull();
  });

  it('значения чистятся от управляющих знаков и обрезаются по длине схемы заказа', () => {
    const { marks } = parseEntryParams(
      `?utm_source=${encodeURIComponent('insta\u0000gram\n')}&utm_campaign=${'c'.repeat(500)}`,
    );
    expect(marks.source).toBe('instagram');
    expect(marks.campaign).toHaveLength(200);
  });

  it('без параметров — пусто', () => {
    expect(parseEntryParams('')).toEqual({ kol: null, promo: null, marks: {} });
  });
});

describe('pickCookies', () => {
  it('берёт _fbc, _fbp, _ttp; остальное игнорирует', () => {
    expect(pickCookies('a=1; _fbp=fb.1.1700.123; _fbc=fb.1.1700.AbC; _ttp=TT_x-1; b=2')).toEqual({
      fbp: 'fb.1.1700.123',
      fbc: 'fb.1.1700.AbC',
      ttp: 'TT_x-1',
    });
  });

  it('странные значения отбрасываются', () => {
    expect(pickCookies('_fbp=<x>; _ttp=' + 'a'.repeat(300))).toEqual({});
    expect(pickCookies('')).toEqual({});
  });
});

describe('mergeEntry', () => {
  const NOW = Date.UTC(2026, 10, 11);

  it('длинный путь страницы входа обрезается до 200 знаков — иначе сервер не примет заказ', () => {
    const long = `/minoksidil/${'a'.repeat(300)}`;
    const next = mergeEntry(null, parseEntryParams('?utm_source=vk'), { path: long, now: NOW });
    expect(next?.entry).toHaveLength(200);
    const old = mergeEntry({ marks: {}, promo: 'A1', entry: long, at: NOW }, parseEntryParams(''), {
      path: '/',
      now: NOW,
    });
    expect(old?.entry).toHaveLength(200);
  });

  const stored: StoredEntry = {
    marks: { source: 'tiktok', campaign: 'old' },
    promo: 'OLD10',
    entry: '/boroda',
    at: NOW - 5 * 24 * 3600 * 1000,
  };
  const none = parseEntryParams('');

  it('новый вход с utm заменяет старый целиком (последний переход)', () => {
    const next = mergeEntry(stored, parseEntryParams('?utm_source=instagram'), {
      path: '/minoksidil',
      now: NOW,
    });
    expect(next).toEqual({
      marks: { source: 'instagram' },
      promo: null,
      entry: '/minoksidil',
      at: NOW,
    });
  });

  it('вход только с промокодом тоже заменяет', () => {
    const next = mergeEntry(stored, parseEntryParams('?promo=anna10'), { path: '/', now: NOW });
    expect(next).toEqual({ marks: {}, promo: 'ANNA10', entry: '/', at: NOW });
  });

  it('вход с меткой клика заменяет', () => {
    const next = mergeEntry(null, parseEntryParams('?ttclid=T9'), { path: '/boroda', now: NOW });
    expect(next?.marks).toEqual({ ttclid: 'T9' });
  });

  it('вход без меток сохраняет прежний источник и срок', () => {
    expect(mergeEntry(stored, none, { path: '/tovar/x', now: NOW })).toEqual(stored);
  });

  it('kol и чужие параметры источник не меняют', () => {
    expect(
      mergeEntry(stored, parseEntryParams('?kol=6&cel=rost'), { path: '/', now: NOW }),
    ).toEqual(stored);
  });

  it('хранится 30 дней: ровно 30 — ещё да, позже — нет', () => {
    const edge = { ...stored, at: NOW - ENTRY_TTL_MS };
    expect(mergeEntry(edge, none, { path: '/', now: NOW })).toEqual(edge);
    expect(mergeEntry(edge, none, { path: '/', now: NOW + 1 })).toBeNull();
  });

  it('просроченный источник заменяется новым, а не оживает', () => {
    const old = { ...stored, at: NOW - ENTRY_TTL_MS - 1 };
    const next = mergeEntry(old, parseEntryParams('?utm_source=meta'), { path: '/', now: NOW });
    expect(next?.marks).toEqual({ source: 'meta' });
  });

  it('мусор в хранилище и пустой вход — null', () => {
    for (const junk of [
      null,
      undefined,
      'x',
      5,
      {},
      { marks: 1, at: NOW },
      { marks: {}, at: 'x' },
    ]) {
      expect(mergeEntry(junk, none, { path: '/', now: NOW })).toBeNull();
    }
  });

  it('из хранилища берутся только известные метки нужной длины', () => {
    const dirty = {
      marks: { source: 'ig', evil: 'x', campaign: 5 },
      promo: 'bad code',
      entry: '/a',
      at: NOW,
    };
    expect(mergeEntry(dirty, none, { path: '/', now: NOW })).toEqual({
      marks: { source: 'ig' },
      promo: null,
      entry: '/a',
      at: NOW,
    });
  });
});

describe('quizHref — чип подбора на странице', () => {
  it('с главной: готовая страница под первый ответ (вопрос 2 — сразу в HTML, N62) и откуда пришли', () => {
    expect(quizHref('rost', '/')).toBe('/podbor/rost?ot=glavnaya');
  });

  it('с витрины: ot — адрес витрины без «/»', () => {
    expect(quizHref('vypadenie', '/boroda')).toBe('/podbor/vypadenie?ot=boroda');
  });

  it('ot — не utm: рекламный источник не затирается, Яндекс склеивает адреса (Clean-param)', () => {
    expect(LINK_PARAMS).toContain('ot');
    expect(parseEntryParams('?ot=glavnaya').marks).toEqual({});
  });
});
