import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import {
  provideClientHydration,
  withNoHttpTransferCache,
  withNoIncrementalHydration,
} from '@angular/platform-browser';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // Без частичной гидратации и кэша HttpClient: они добавляют встроенные скрипты (хеши в CSP) и ~19 КБ.
    // Частичную гидратацию (@defer … hydrate) включаем вместе с первым таким блоком.
    provideClientHydration(withNoIncrementalHydration(), withNoHttpTransferCache()),
  ],
};
