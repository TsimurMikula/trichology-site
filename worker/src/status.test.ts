import { describe, expect, it } from 'vitest';
import { parseCallback, statusButtons, statusLine, withStatus } from './status';

describe('кнопки статусов', () => {
  it('пять кнопок; данные кнопки разбираются обратно', () => {
    const buttons = statusButtons('1042');
    expect(buttons.map((b) => b.text)).toEqual([
      'Подтверждён',
      'Отправлен',
      'Выкуплен',
      'Отказ',
      'Отменён',
    ]);
    expect(buttons[2]?.callback_data).toBe('s:1042:redeemed');
    expect(parseCallback('s:1042:redeemed')).toEqual({ number: '1042', status: 'redeemed' });
  });

  it('чужие и битые данные кнопки → null', () => {
    for (const data of [
      '',
      'x:1042:sent',
      's:1042:new',
      's:1042:drop table',
      's::sent',
      's:1:2:sent',
    ]) {
      expect(parseCallback(data)).toBeNull();
    }
  });
});

describe('statusLine', () => {
  const at = new Date('2026-11-14T10:00:00Z');
  it('статус и дата по Минску', () => {
    expect(statusLine('confirmed', at, null)).toBe('✅ Подтверждён 14.11');
    expect(statusLine('refused', new Date('2026-11-14T22:30:00Z'), null)).toBe('❌ Отказ 15.11');
  });
  it('выкуплен: дата напоминания или «вручную»', () => {
    expect(statusLine('redeemed', at, { kind: 'date', date: '2026-12-05' })).toBe(
      '💰 Выкуплен 14.11 · 🔔 напомнить 05.12',
    );
    expect(statusLine('redeemed', at, { kind: 'manual' })).toBe(
      '💰 Выкуплен 14.11 · 🔔 напомнить вручную',
    );
  });
});

describe('withStatus — строка статуса в начале сообщения', () => {
  const entities = [{ type: 'bold', offset: 2, length: 4 }];

  it('добавляет строку и сдвигает разметку', () => {
    expect(withStatus('🟢 Заказ\nтело', entities, '✅ Подтверждён 14.11')).toEqual({
      text: '✅ Подтверждён 14.11\n🟢 Заказ\nтело',
      entities: [{ type: 'bold', offset: 2 + '✅ Подтверждён 14.11\n'.length, length: 4 }],
    });
  });

  it('заменяет прежнюю строку статуса, а не копит', () => {
    const first = withStatus('🟢 Заказ\nтело', entities, '✅ Подтверждён 14.11');
    const second = withStatus(first.text, first.entities, '📦 Отправлен 15.11');
    expect(second).toEqual({
      text: '📦 Отправлен 15.11\n🟢 Заказ\nтело',
      entities: [{ type: 'bold', offset: 2 + '📦 Отправлен 15.11\n'.length, length: 4 }],
    });
  });
});
