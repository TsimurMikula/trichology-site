import { createTracker, type Track } from '../../../domain/track';
import { googleAdapter } from './google';
import { metrikaAdapter } from './metrika';
import { analytics } from './site-data';

/** Отправка событий во включённые сервисы — отдельный кусок: грузится при первом событии. */
export const createSend = (): Track => {
  const metrika = metrikaAdapter(analytics.metrika.counterId);
  const google = googleAdapter(analytics.google.tagId, {
    conversion: analytics.google.conversion,
    origin: typeof location === 'undefined' ? '' : location.origin,
  });
  return createTracker([metrika, google], (adapter) =>
    adapter === metrika ? analytics.metrika.enabled : analytics.google.enabled,
  );
};
