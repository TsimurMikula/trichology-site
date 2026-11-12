// Что отправить в Яндекс Метрику по событию сайта. Только известные поля: телефон, имя и прочее
// личное в Метрику не уходит, даже если кто-то по ошибке положил его в данные события.
import type { AnalyticsData, AnalyticsEvent } from './track';

export type MetrikaCall =
  | { kind: 'hit'; url: string }
  | { kind: 'goal'; goal: string; params: Record<string, string | number> };

const SAFE_PARAMS = ['productId', 'units'] as const;

export const metrikaCall = (event: AnalyticsEvent, data?: AnalyticsData): MetrikaCall | null => {
  if (event === 'page_view') {
    const path = data?.['path'];
    return typeof path === 'string' ? { kind: 'hit', url: path } : null;
  }
  const params: Record<string, string | number> = {};
  for (const key of SAFE_PARAMS) {
    const value = data?.[key];
    if (value !== undefined) params[key] = value;
  }
  const value = data?.['value'];
  if (event === 'order_placed' && typeof value === 'number') {
    params['order_price'] = value;
    params['currency'] = 'BYN';
  }
  return { kind: 'goal', goal: event, params };
};
