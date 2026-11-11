import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';

type Kind = 'local' | 'session';

/**
 * localStorage / sessionStorage с try/catch: во встроенных браузерах Instagram / TikTok и в
 * приватном режиме хранилище бывает недоступно — сайт работает дальше без него.
 * Читать только после показа страницы (пререндер не знает браузера).
 */
@Injectable({ providedIn: 'root' })
export class BrowserStorage {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  private area(kind: Kind): Storage | null {
    if (!this.browser) return null;
    try {
      return kind === 'local' ? localStorage : sessionStorage;
    } catch {
      return null;
    }
  }

  read(kind: Kind, key: string): unknown {
    try {
      const raw = this.area(kind)?.getItem(key);
      return raw ? (JSON.parse(raw) as unknown) : null;
    } catch {
      return null;
    }
  }

  write(kind: Kind, key: string, value: unknown): void {
    try {
      this.area(kind)?.setItem(key, JSON.stringify(value));
    } catch {
      // нет места или запрещено — черновик проживёт до закрытия вкладки
    }
  }
}
