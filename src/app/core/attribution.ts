import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { mergeEntry, parseEntryParams, pickCookies, type StoredEntry } from '../../../domain/entry';
import type { Attribution as OrderAttribution } from '../../../domain/order';
import { BrowserStorage } from './browser-storage';

/** Ключ с версией: сменится форма — старый просто не прочитается. */
const KEY = 'gustota.entry.v1';

/**
 * Откуда пришёл покупатель: utm, метки кликов, промокод из ссылки. Хранится в браузере 30 дней,
 * последний переход заменяет прежний (docs/data.md §5). `capture()` вызывается при старте, до
 * первого показа: хранилище не влияет на разметку, а адрес ещё не очищен страницей заказа.
 */
@Injectable({ providedIn: 'root' })
export class Attribution {
  private readonly storage = inject(BrowserStorage);
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private entry: StoredEntry | null = null;
  /** Правило подбора, с которого товар попал в заказ (до перезагрузки страницы). */
  private quizRule: string | null = null;

  capture(): void {
    if (!this.browser) return;
    const { location } = this.document.defaultView ?? window;
    this.entry = mergeEntry(this.storage.read('local', KEY), parseEntryParams(location.search), {
      path: location.pathname,
      now: Date.now(),
    });
    if (this.entry) this.storage.write('local', KEY, this.entry);
  }

  /** «Заказать» из подбора: друг увидит в сообщении, какое правило сработало. */
  noteQuiz(rule: string): void {
    this.quizRule = rule;
  }

  /** Промокод из ссылки: страница заказа подставит его в поле. */
  promo(): string | null {
    return this.entry?.promo ?? null;
  }

  /** Источник для заказа: метки, куки Meta и TikTok на момент заказа, страница входа, подбор. */
  forOrder(fallbackEntry: string | null): OrderAttribution {
    const entry = this.entry?.entry ?? fallbackEntry;
    return {
      ...this.entry?.marks,
      ...pickCookies(this.document.cookie),
      ...(entry ? { entry } : {}),
      ...(this.quizRule ? { quiz: this.quizRule } : {}),
    };
  }
}
