import { Injectable } from '@angular/core';
import { createTracker, type AnalyticsData, type AnalyticsEvent } from '../../../domain/track';
import { analytics } from './site-data';
import { metrikaAdapter } from './metrika';

/** `track(event, data?)` — единая точка (логика — `domain/track`). Метрика включается в `analytics.json`; Meta и TikTok добавит задача 10. */
@Injectable({ providedIn: 'root' })
export class Analytics {
  private readonly metrika = metrikaAdapter(analytics.metrika.counterId);
  private readonly send = createTracker(
    [this.metrika],
    (adapter) => adapter === this.metrika && analytics.metrika.enabled,
  );

  track(event: AnalyticsEvent, data?: AnalyticsData): void {
    this.send(event, data);
  }
}
