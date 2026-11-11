import { Injectable } from '@angular/core';

/** События из docs/analytics-seo.md §7. */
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
export type AnalyticsAdapter = (event: AnalyticsEvent, data?: AnalyticsData) => void;

/** `track(event, data?)` — единая точка. Адаптеры сервисов (Метрика, Meta, TikTok) добавят задачи 08 и 10. */
@Injectable({ providedIn: 'root' })
export class Analytics {
  private readonly adapters: AnalyticsAdapter[] = [];

  track(event: AnalyticsEvent, data?: AnalyticsData): void {
    for (const adapter of this.adapters) {
      try {
        adapter(event, data);
      } catch {
        // аналитика не должна ломать сайт
      }
    }
  }
}
