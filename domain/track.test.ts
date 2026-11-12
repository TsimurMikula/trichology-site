import { describe, expect, it, vi } from 'vitest';
import { createTracker, type TrackAdapter } from './track';

const adapter = () => {
  const handle = vi.fn<TrackAdapter['handle']>();
  return { name: 'test', handle };
};

describe('createTracker', () => {
  it('шлёт событие только включённым адаптерам', () => {
    const on = adapter();
    const off = adapter();
    const track = createTracker([on, off], (a) => a === on);
    track('view_item', { productId: 'x' });
    expect(on.handle).toHaveBeenCalledWith('view_item', { productId: 'x' });
    expect(off.handle).not.toHaveBeenCalled();
  });

  it('ошибка адаптера не пробрасывается и не мешает остальным', () => {
    const broken = adapter();
    broken.handle.mockImplementation(() => {
      throw new Error('метрика недоступна');
    });
    const next = adapter();
    const track = createTracker([broken, next], () => true);
    expect(() => {
      track('page_view');
    }).not.toThrow();
    expect(next.handle).toHaveBeenCalledOnce();
  });

  it('order_placed с одним номером уходит один раз, с другим — снова', () => {
    const a = adapter();
    const track = createTracker([a], () => true);
    track('order_placed', { number: 1001, value: 25 });
    track('order_placed', { number: 1001, value: 25 });
    track('order_placed', { number: 1002, value: 30 });
    expect(a.handle).toHaveBeenCalledTimes(2);
  });

  it('order_placed без номера не отбрасывается', () => {
    const a = adapter();
    const track = createTracker([a], () => true);
    track('order_placed', { value: 25 });
    track('order_placed', { value: 25 });
    expect(a.handle).toHaveBeenCalledTimes(2);
  });

  it('без адаптеров ничего не происходит', () => {
    expect(() => {
      createTracker([], () => true)('page_view');
    }).not.toThrow();
  });
});
