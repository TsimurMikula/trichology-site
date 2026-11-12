// Единая точка аналитики: события из docs/analytics-seo.md §7. Чистая логика без браузера —
// сервисы (Метрика, позже Meta и TikTok) подключаются адаптерами.

export type AnalyticsEvent =
  | 'page_view'
  | 'view_item'
  | 'quiz_start'
  | 'quiz_complete'
  | 'add_to_order'
  | 'begin_checkout'
  | 'order_placed'
  | 'contact_telegram';

export type AnalyticsData = Readonly<Record<string, string | number>>;

/** Поля события, которые можно отдавать чужим сервисам: только эти, без личных данных. */
export const safeParams = (data?: AnalyticsData): Record<string, string | number> => {
  const params: Record<string, string | number> = {};
  for (const key of ['productId', 'units']) {
    const value = data?.[key];
    if (value !== undefined) params[key] = value;
  }
  return params;
};

export interface TrackAdapter {
  name: string;
  handle: (event: AnalyticsEvent, data?: AnalyticsData) => void;
}

export type Track = (event: AnalyticsEvent, data?: AnalyticsData) => void;

/**
 * `track(event, data?)`: событие получают только включённые адаптеры; ошибка адаптера не ломает сайт
 * и не мешает остальным; `order_placed` с тем же номером заказа повторно не уходит.
 */
export const createTracker = (
  adapters: readonly TrackAdapter[],
  isEnabled: (adapter: TrackAdapter) => boolean,
): Track => {
  const placed = new Set<string | number>();
  return (event, data) => {
    const number = data?.['number'];
    if (event === 'order_placed' && number !== undefined) {
      if (placed.has(number)) return;
      placed.add(number);
    }
    for (const adapter of adapters) {
      if (!isEnabled(adapter)) continue;
      try {
        adapter.handle(event, data);
      } catch {
        // аналитика не должна ломать сайт
      }
    }
  };
};
