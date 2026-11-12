// Что отправить в тег Google (GA4 и Google Ads) по событию сайта. Только известные поля:
// телефон, имя и прочее личное в Google не уходит, даже если оно попало в данные события.
import type { AnalyticsData, AnalyticsEvent } from './track';

export interface GtagCall {
  /** Имя события для `gtag('event', name, params)`. */
  name: string;
  params: Record<string, string | number>;
}

export interface GtagConfig {
  /** Метка конверсии Google Ads «AW-123/abc»; пустая — только GA4. */
  conversion: string;
}

const EVENT_NAMES: Partial<Record<AnalyticsEvent, string>> = {
  view_item: 'view_item',
  add_to_order: 'add_to_cart',
  begin_checkout: 'begin_checkout',
  contact_telegram: 'contact',
  quiz_start: 'quiz_start',
  quiz_complete: 'quiz_complete',
};

const SAFE_PARAMS = ['productId', 'units'] as const;

export const gtagCalls = (
  event: AnalyticsEvent,
  data: AnalyticsData | undefined,
  { conversion }: GtagConfig,
): GtagCall[] => {
  if (event === 'page_view') {
    const path = data?.['path'];
    return typeof path === 'string' ? [{ name: 'page_view', params: { page_path: path } }] : [];
  }
  if (event === 'order_placed') {
    const value = data?.['value'];
    const number = data?.['number'];
    const params: Record<string, string | number> = { currency: 'BYN' };
    if (typeof value === 'number') params['value'] = value;
    if (number !== undefined) params['transaction_id'] = String(number);
    const calls: GtagCall[] = [{ name: 'purchase', params }];
    if (conversion !== '') {
      calls.push({ name: 'conversion', params: { send_to: conversion, ...params } });
    }
    return calls;
  }
  const name = EVENT_NAMES[event];
  if (name === undefined) return [];
  const params: Record<string, string | number> = {};
  for (const key of SAFE_PARAMS) {
    const value = data?.[key];
    if (value !== undefined) params[key] = value;
  }
  return [{ name, params }];
};
