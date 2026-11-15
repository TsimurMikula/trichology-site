import {
  type ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import {
  provideClientHydration,
  withEventReplay,
  withNoHttpTransferCache,
  withNoIncrementalHydration,
} from '@angular/platform-browser';
import { routes } from './app.routes';
import { Attribution } from './core/attribution';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // scrollPositionRestoration — новая страница открывается сверху, «Назад» возвращает на прежнее место (п. 7а.3);
    // anchorScrolling — ссылки с якорем из меню и блоков («/#kak-zakazat») прокручивают к блоку
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
    ),
    // Источник заказа (utm, метки, промокод) читаем до первого показа: страница заказа очищает адрес
    provideAppInitializer(() => {
      inject(Attribution).capture();
    }),
    // Без частичной гидратации и кэша HttpClient: они добавляют встроенные скрипты (хеши в CSP) и ~19 КБ.
    // Частичную гидратацию (@defer … hydrate) включаем вместе с первым таким блоком.
    // Повтор событий: нажатие до запуска скрипта (ответ на готовой странице подбора /podbor/rost) не теряется (N62).
    provideClientHydration(
      withEventReplay(),
      withNoIncrementalHydration(),
      withNoHttpTransferCache(),
    ),
  ],
};
