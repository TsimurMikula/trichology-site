// Что отправить в Яндекс Метрику по событию сайта. Только известные поля: телефон, имя и прочее
// личное в Метрику не уходит, даже если кто-то по ошибке положил его в данные события.
import { safeParams, type AnalyticsData, type AnalyticsEvent } from './track';

export type MetrikaCall =
  | { kind: 'hit'; url: string }
  | { kind: 'goal'; goal: string; params: Record<string, string | number> };

export const metrikaCall = (event: AnalyticsEvent, data?: AnalyticsData): MetrikaCall | null => {
  if (event === 'page_view') {
    const path = data?.['path'];
    return typeof path === 'string' ? { kind: 'hit', url: path } : null;
  }
  const params = safeParams(data);
  const value = data?.['value'];
  if (event === 'order_placed' && typeof value === 'number') {
    params['order_price'] = value;
    params['currency'] = 'BYN';
  }
  return { kind: 'goal', goal: event, params };
};
