import { describe, expect, it } from 'vitest';
import { deliveryDays, deliveryWindow, formatDeliveryWindow, onOrderNote } from './delivery';
import { deliveryTotal } from './pricing';
import type { Delivery } from './schema';

const delivery: Delivery = {
  carrier: 'Белпочта',
  price: 5,
  freeFrom: 150,
  nudgeWithin: 100,
  handlingDays: 1,
  onOrderDaysMax: 2,
  daysMin: 2,
  daysMax: 4,
  returns: { days: 14 },
};

// 2026-11-09 — понедельник
const at = (iso: string) => new Date(iso);

describe('deliveryWindow', () => {
  it('сегодня + handlingDays + 2…4 дня', () => {
    // пн 9.11 + 1 + 2 = чт 12.11; пн 9.11 + 1 + 4 = сб 14.11
    const w = deliveryWindow(at('2026-11-09T09:00:00+03:00'), delivery);
    expect(formatDeliveryWindow(w)).toBe('12–14 ноября');
  });

  it('воскресенья не считаются днями', () => {
    // чт 12.11 + 1 + 2: пт 13, сб 14, (вс 15 пропуск), пн 16 → 16.11; +4 → вт 17, ср 18? считаем: 13,14,16,17,18
    const w = deliveryWindow(at('2026-11-12T09:00:00+03:00'), delivery);
    expect(w.from).toEqual({ month: 11, day: 16 });
    expect(w.to).toEqual({ month: 11, day: 18 });
  });

  it('учитывает часовой пояс Минска, а не UTC', () => {
    // 22:30 UTC в среду 11.11 — уже четверг 12.11 в Минске (UTC+3)
    const w = deliveryWindow(at('2026-11-11T22:30:00Z'), delivery);
    expect(w.from).toEqual({ month: 11, day: 16 });
  });

  it('переход через границу месяца', () => {
    // пн 30.11 + 1 + 2 = чт 3.12; + 4 = сб 5.12
    const w = deliveryWindow(at('2026-11-30T09:00:00+03:00'), delivery);
    expect(formatDeliveryWindow(w)).toBe('3–5 декабря');
  });

  it('диапазон через месяц: обе даты с названиями', () => {
    // пт 27.11 + 1: сб 28, пн 30 (вс 29 пропуск) +... from: 28,30,1 → 1 дек; to: 28,30,1,2,3 → 3 дек
    const w = deliveryWindow(at('2026-11-27T09:00:00+03:00'), delivery);
    expect(formatDeliveryWindow(w)).toBe('1–3 декабря');
  });

  it('диапазон через месяц: обе даты с названиями', () => {
    // вт 24.11: +3 → пт 27.11; +7 → ср 2.12
    const w = deliveryWindow(at('2026-11-24T09:00:00+03:00'), { ...delivery, daysMax: 6 });
    expect(formatDeliveryWindow(w)).toBe('27 ноября – 2 декабря');
  });
});

describe('deliveryWindow: товар под заказ (N94)', () => {
  it('отправка через handlingDays…onOrderDaysMax: окно шире на верхней границе', () => {
    // пн 9.11: от 1 + 2 = чт 12.11; до 2 + 4 = пн 16.11 (вс 15 пропуск)
    const w = deliveryWindow(at('2026-11-09T09:00:00+03:00'), delivery, true);
    expect(formatDeliveryWindow(w)).toBe('12–16 ноября');
  });

  it('без «под заказ» — прежнее окно', () => {
    const w = deliveryWindow(at('2026-11-09T09:00:00+03:00'), delivery, false);
    expect(formatDeliveryWindow(w)).toBe('12–14 ноября');
  });

  it('подпись срока отправки — «отправим через 1–2 дня»', () => {
    expect(onOrderNote(delivery)).toBe('отправим через 1–2 дня');
    expect(onOrderNote({ ...delivery, handlingDays: 2, onOrderDaysMax: 5 })).toBe(
      'отправим через 2–5 дней',
    );
    expect(onOrderNote({ ...delivery, handlingDays: 2, onOrderDaysMax: 2 })).toBe(
      'отправим через 2 дня',
    );
  });
});

describe('deliveryTotal', () => {
  it('доставка в копейках, пока сумма ниже порога', () => {
    expect(deliveryTotal(9500, delivery)).toBe(500);
  });

  it('от порога freeFrom — бесплатно', () => {
    expect(deliveryTotal(15000, delivery)).toBe(0);
    expect(deliveryTotal(14999, delivery)).toBe(500);
  });
});

describe('deliveryDays', () => {
  it('срок доставки словами — для HTML до показа точных дат', () => {
    expect(deliveryDays(delivery)).toBe('2–4 дня');
    expect(deliveryDays({ ...delivery, daysMin: 3, daysMax: 5 })).toBe('3–5 дней');
  });
});
