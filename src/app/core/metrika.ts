import { metrikaCall } from '../../../domain/metrika';
import type { TrackAdapter } from '../../../domain/track';

type Ym = ((...args: unknown[]) => void) & { a?: unknown[][] };

const TAG_URL = 'https://mc.yandex.ru/metrika/tag.js';
/** Скрипт Метрики грузится после показа страницы, но не позже этого срока. */
const LOAD_WITHIN_MS = 3000;

/**
 * Адаптер Яндекс Метрики. Очередь `ym` создаётся сразу, сам скрипт грузится после показа страницы.
 * Просмотры шлём вручную (`defer`), Вебвизор не записывает поля формы заказа (класс `ym-disable-keys`).
 * При пререндере (нет `window`) ничего не делает.
 */
export const metrikaAdapter = (counterId: number): TrackAdapter => {
  let ready = false;

  const ym = (): Ym => {
    const w = window as Window & { ym?: Ym };
    if (w.ym) return w.ym;
    const queue: Ym = (...args: unknown[]) => {
      (queue.a ??= []).push(args);
    };
    w.ym = queue;
    return queue;
  };

  const start = (): void => {
    ready = true;
    ym()(counterId, 'init', {
      defer: true,
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true,
      webvisor: true,
    });
    const load = (): void => {
      const script = document.createElement('script');
      script.async = true;
      script.src = TAG_URL;
      document.head.appendChild(script);
    };
    let done = false;
    const once = (): void => {
      if (!done) {
        done = true;
        load();
      }
    };
    setTimeout(once, LOAD_WITHIN_MS);
    if ('requestIdleCallback' in window)
      window.requestIdleCallback(once, { timeout: LOAD_WITHIN_MS });
  };

  return {
    name: 'metrika',
    handle: (event, data) => {
      if (typeof window === 'undefined') return;
      const call = metrikaCall(event, data);
      if (call === null) return;
      if (!ready) start();
      if (call.kind === 'hit') ym()(counterId, 'hit', call.url);
      else ym()(counterId, 'reachGoal', call.goal, call.params);
    },
  };
};
