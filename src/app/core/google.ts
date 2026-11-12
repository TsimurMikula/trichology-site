import { gtagCalls, type GtagConfig } from '../../../domain/gtag';
import type { TrackAdapter } from '../../../domain/track';

type Gtag = (...args: unknown[]) => void;

const TAG_URL = 'https://www.googletagmanager.com/gtag/js';
/** Скрипт Google грузится после показа страницы, но не позже этого срока. */
const LOAD_WITHIN_MS = 3000;

/**
 * Адаптер тега Google (GA4 и Google Ads). Очередь `dataLayer` создаётся сразу, сам скрипт грузится
 * после показа страницы. Просмотры шлём вручную (`send_page_view: false`).
 * При пререндере (нет `window`) ничего не делает.
 */
export const googleAdapter = (tagId: string, config: GtagConfig): TrackAdapter => {
  let ready = false;

  const gtag = (): Gtag => {
    const w = window as Window & { dataLayer?: unknown[]; gtag?: Gtag };
    if (w.gtag) return w.gtag;
    const layer = (w.dataLayer ??= []);
    // gtag.js читает именно объекты `arguments`, а не обычные массивы
    w.gtag = function () {
      // eslint-disable-next-line prefer-rest-params
      layer.push(arguments);
    };
    return w.gtag;
  };

  const start = (): void => {
    ready = true;
    const g = gtag();
    g('js', new Date());
    g('config', tagId, { send_page_view: false });
    let done = false;
    const load = (): void => {
      if (done) return;
      done = true;
      const script = document.createElement('script');
      script.async = true;
      script.src = `${TAG_URL}?id=${encodeURIComponent(tagId)}`;
      document.head.appendChild(script);
    };
    setTimeout(load, LOAD_WITHIN_MS);
    if ('requestIdleCallback' in window)
      window.requestIdleCallback(load, { timeout: LOAD_WITHIN_MS });
  };

  return {
    name: 'google',
    handle: (event, data) => {
      if (typeof window === 'undefined') return;
      const calls = gtagCalls(event, data, config);
      if (calls.length === 0) return;
      if (!ready) start();
      for (const { name, params } of calls) gtag()('event', name, params);
    },
  };
};
