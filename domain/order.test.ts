import { describe, expect, it } from 'vitest';
import { formatPhone, normalizePhone, validateOrder } from './order';
import type { Product } from './schema';

describe('normalizePhone', () => {
  it.each(['+375 (29) 123-45-67', '80291234567', '291234567', '375291234567', '8 029 123 45 67'])(
    '%s → +375291234567',
    (input) => {
      expect(normalizePhone(input)).toEqual({ ok: true, phone: '+375291234567' });
    },
  );

  it('городской номер Минска тоже принимается', () => {
    expect(normalizePhone('+375 17 123-45-67')).toEqual({ ok: true, phone: '+375171234567' });
  });

  it.each(['29123456', '+375 29 123 45 6', '', '12345678901234'])(
    '%s — ошибка: мало или много цифр',
    (input) => {
      expect(normalizePhone(input).ok).toBe(false);
    },
  );

  it.each(['+7 999 123-45-67', '+48 512 345 678', '+380 50 123 4567'])(
    '%s — чужой код страны → ошибка',
    (input) => {
      expect(normalizePhone(input).ok).toBe(false);
    },
  );

  it('неизвестный код оператора → ошибка', () => {
    expect(normalizePhone('+375 99 123-45-67').ok).toBe(false);
  });

  it('formatPhone: привычный вид для поля', () => {
    expect(formatPhone('+375291234567')).toBe('+375 29 123-45-67');
  });
});

describe('validateOrder', () => {
  const products = [
    {
      id: 'lotion-x-100',
      packs: [{ units: 1 }, { units: 3, price: 270, default: true }, { units: 6, price: 510 }],
    },
    { id: 'serum-x', packs: [{ units: 1, default: true }] },
  ] as unknown as Product[];

  const request = (patch: Record<string, unknown> = {}) => ({
    clientOrderId: 'c0ffee00-1111-4222-8333-444455556666',
    lines: [{ productId: 'lotion-x-100', units: 3 }],
    recipient: { name: '  Иванова   Анна ', phone: '8 029 123-45-67' },
    office: { city: ' Смолевичи ', index: '222201' },
    promo: ' anna10 ',
    remindRefill: true,
    attribution: { entry: '/tovar/losyon', source: 'instagram' },
    clientTotal: 24800,
    captchaToken: 'token',
    website: '',
    ...patch,
  });

  const fieldsOf = (input: unknown) => {
    const result = validateOrder(input, products);
    if (result.ok) throw new Error('ожидали ошибку');
    return result.fields;
  };

  it('верный запрос — нормализованный заказ', () => {
    expect(validateOrder(request(), products)).toEqual({
      ok: true,
      order: {
        clientOrderId: 'c0ffee00-1111-4222-8333-444455556666',
        lines: [{ productId: 'lotion-x-100', units: 3 }],
        recipient: { name: 'Иванова Анна', phone: '+375291234567' },
        office: { city: 'Смолевичи', index: '222201' },
        promo: 'ANNA10',
        remindRefill: true,
        attribution: { entry: '/tovar/losyon', source: 'instagram' },
        clientTotal: 24800,
        captchaToken: 'token',
      },
    });
  });

  it('необязательное: индекс, промокод, капча, источник', () => {
    const result = validateOrder(
      request({
        office: { city: 'Минск', index: '' },
        promo: '',
        captchaToken: undefined,
        attribution: undefined,
      }),
      products,
    );
    expect(result).toMatchObject({
      ok: true,
      order: {
        office: { city: 'Минск', index: null },
        promo: null,
        captchaToken: null,
        attribution: {},
      },
    });
  });

  it('пустые поля — ошибка у каждого', () => {
    const fields = fieldsOf(
      request({ recipient: { name: ' ', phone: '' }, office: { city: '', index: null } }),
    );
    expect(Object.keys(fields).sort()).toEqual(['city', 'name', 'phone']);
  });

  it('одно слово в имени принимается: фамилию друг уточнит при звонке (потерянный заказ дороже)', () => {
    expect(
      validateOrder(request({ recipient: { name: 'Анна', phone: '291234567' } }), products).ok,
    ).toBe(true);
  });

  it('длины полей ограничены', () => {
    const long = 'а'.repeat(81);
    const fields = fieldsOf(
      request({
        recipient: { name: `${long} ${long}`, phone: '291234567' },
        office: { city: 'г'.repeat(61), index: null },
        promo: 'P'.repeat(31),
      }),
    );
    expect(Object.keys(fields).sort()).toEqual(['city', 'name', 'promo']);
  });

  it('индекс — 6 цифр, начинается с 2', () => {
    expect(fieldsOf(request({ office: { city: 'Минск', index: '12345' } })).index).toBeDefined();
  });

  it('неверный телефон', () => {
    expect(
      fieldsOf(request({ recipient: { name: 'Иванова Анна', phone: '+7 999 123-45-67' } })).phone,
    ).toMatch(/\+375/);
  });

  it('несуществующая фасовка или товар — ошибка позиций', () => {
    expect(
      fieldsOf(request({ lines: [{ productId: 'lotion-x-100', units: 2 }] })).lines,
    ).toBeDefined();
    expect(
      fieldsOf(request({ lines: [{ productId: 'net-takogo', units: 1 }] })).lines,
    ).toBeDefined();
  });

  it('пустой заказ и один товар дважды — ошибка позиций', () => {
    expect(fieldsOf(request({ lines: [] })).lines).toBeDefined();
    expect(
      fieldsOf(
        request({
          lines: [
            { productId: 'serum-x', units: 1 },
            { productId: 'serum-x', units: 1 },
          ],
        }),
      ).lines,
    ).toBeDefined();
  });

  it('не объект или чужие типы — ошибка формы', () => {
    expect(fieldsOf('строка').form).toBeDefined();
    expect(fieldsOf(request({ clientTotal: '248' })).form).toBeDefined();
    expect(fieldsOf(request({ clientOrderId: '1' })).form).toBeDefined();
  });

  it('общая ошибка и ошибка позиции — по-русски, без текста библиотеки проверки', () => {
    const russian = /^[^A-Za-z]*$/;
    expect(fieldsOf(request({ clientOrderId: '1' })).form).toMatch(russian);
    expect(fieldsOf(request({ clientTotal: -1 })).form).toMatch(russian);
    expect(fieldsOf(request({ lines: [{ productId: 'serum-x', units: 1.5 }] })).lines).toMatch(
      russian,
    );
  });

  it('испорченный источник (слишком длинная метка) не мешает заказу — источник пустой', () => {
    const result = validateOrder(
      request({ attribution: { source: 'instagram', entry: `/${'a'.repeat(300)}` } }),
      products,
    );
    expect(result.ok && result.order.attribution).toEqual({});
  });
});

describe('validateOrder — все ошибки сразу', () => {
  it('пустое имя и чужой телефон — обе ошибки в одном ответе', () => {
    const result = validateOrder(
      {
        clientOrderId: 'c0ffee00-1111',
        lines: [{ productId: 'serum-x', units: 1 }],
        recipient: { name: '', phone: '+7 999 123-45-67' },
        office: { city: 'Минск' },
        clientTotal: 100,
      },
      [{ id: 'serum-x', packs: [{ units: 1 }] }] as unknown as Product[],
    );
    expect(result.ok ? [] : Object.keys(result.fields).sort()).toEqual(['name', 'phone']);
  });
});
