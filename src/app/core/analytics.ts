import { Injectable } from '@angular/core';
import { createTracker, type AnalyticsData, type AnalyticsEvent } from '../../../domain/track';
import { googleAdapter } from './google';
import { metrikaAdapter } from './metrika';
import { analytics } from './site-data';

/** `track(event, data?)` — единая точка (логика — `domain/track`). Сервисы включаются в `analytics.json`; Meta и TikTok добавит задача 10. */
@Injectable({ providedIn: 'root' })
export class Analytics {
  private readonly metrika = metrikaAdapter(analytics.metrika.counterId);
  private readonly google = googleAdapter(analytics.google.tagId, {
    conversion: analytics.google.conversion,
  });
  private readonly send = createTracker([this.metrika, this.google], (adapter) =>
    adapter === this.metrika ? analytics.metrika.enabled : analytics.google.enabled,
  );

  track(event: AnalyticsEvent, data?: AnalyticsData): void {
    this.send(event, data);
  }
}
