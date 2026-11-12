import { Injectable } from '@angular/core';
import type { AnalyticsData, AnalyticsEvent, Track } from '../../../domain/track';
import { analytics } from './site-data';

const ANY_ENABLED = analytics.metrika.enabled || analytics.google.enabled;

/**
 * `track(event, data?)` — единая точка (логика — `domain/track`). Сервисы включаются в `analytics.json`;
 * код отправки (`tracker.ts`) не входит в стартовый JS и не грузится, пока все сервисы выключены.
 * События ждут загрузки куска и уходят в том же порядке. Meta и TikTok добавит задача 10.
 */
@Injectable({ providedIn: 'root' })
export class Analytics {
  private send?: Promise<Track>;

  track(event: AnalyticsEvent, data?: AnalyticsData): void {
    if (!ANY_ENABLED) return;
    this.send ??= import('./tracker').then((m) => m.createSend());
    // Кусок не загрузился (нет сети) — аналитика молча пропускает событие, сайт работает.
    this.send.then(
      (send) => {
        send(event, data);
      },
      () => undefined,
    );
  }
}
