import { ApplicationRef, DOCUMENT, Injectable, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

/** Сколько ждём, пока дорисуется отложенное (блок «Все товары» главной, выбор фильтров из адреса). */
const WAIT_MS = 3000;
/** Действия покупателя, после которых прокрутку больше не трогаем. */
const USER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * «Назад» к прежнему месту — сразу и без мелькания подвала (N107, N108).
 * Роутер создаёт страницу, но её списки (`@for`) и отложенные блоки (`@defer`) дорисовывает следующей проверкой,
 * а прокрутку ставит ещё позже. Между этими шагами браузер успевал показать кадр: страница короткая, прокрутка
 * наверху или упирается в конец — виден подвал. Здесь при возврате «Назад» ниже начала страницы — в той же задаче,
 * где роутер показал страницу: `pending` = true (блок-обёртка по нему рисует отложенное сразу), страница
 * дорисовывается целиком, прокрутка — на место. Пока страница растёт — то же перед каждым кадром (ResizeObserver);
 * если отложенное ещё не пришло, `main` временно вытягивается до места, чтобы подвал не попал на экран.
 * Покупатель сам тронул экран или прошло 3 с — перестаём.
 * Не в стартовом коде всего сайта (подбор упирается в лимит 110 КБ): создают страницы с сетками товаров —
 * страница из блоков, сетка с фильтрами, подборка.
 */
@Injectable({ providedIn: 'root' })
export class ScrollRestore {
  /** Идёт возврат «Назад» ниже начала страницы: отложенные блоки рисовать сразу. */
  readonly pending = signal(false);

  private readonly window = inject(DOCUMENT).defaultView;
  private readonly app = inject(ApplicationRef);
  private stop: (() => void) | null = null;

  constructor() {
    const win = this.window;
    if (!win) return; // пререндер: прокрутки нет
    const router = inject(Router);
    // Где была прокрутка на каждом переходе (как у роутера, но нужна раньше его события Scroll)
    const tops = new Map<number, number>();
    let lastId = untracked(router.lastSuccessfulNavigation)?.id ?? 0;
    let back = 0;
    router.events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        tops.set(lastId, win.scrollY);
        back =
          event.navigationTrigger === 'popstate' ? (event.restoredState?.navigationId ?? 0) : 0;
      } else if (event instanceof NavigationEnd) {
        lastId = event.id;
        this.stop?.();
        const top = back ? (tops.get(back) ?? 0) : 0;
        // Наверх роутер вернёт сам: отложенное выше места не стоит
        if (top > 0) this.restore(top);
      }
    });
  }

  private restore(top: number): void {
    const win = this.window;
    if (!win) return;
    const doc = win.document;
    // Короткая отложенная сетка (с фильтром) может не удлинять страницу «до места», но стоит выше него —
    // поэтому рисуем отложенное при любом возврате ниже начала и докручиваем, пока страница меняется.
    this.pending.set(true);
    const fit = () => {
      try {
        this.app.tick();
      } catch {
        // проверка уже идёт — она и дорисует
      }
      const main = doc.querySelector('main');
      if (main) {
        main.style.minHeight = '';
        const lack = top + win.innerHeight - doc.documentElement.scrollHeight;
        if (lack > 0) main.style.minHeight = `${String(main.offsetHeight + lack)}px`;
      }
      win.scrollTo(0, top);
    };
    fit();
    const timer = win.setTimeout(() => {
      done();
    }, WAIT_MS);
    const observer = new ResizeObserver(fit);
    observer.observe(doc.body);
    const done = () => {
      win.clearTimeout(timer);
      observer.disconnect();
      for (const type of USER_INPUT) win.removeEventListener(type, done);
      doc.querySelector('main')?.style.removeProperty('min-height');
      this.pending.set(false);
      this.stop = null;
    };
    for (const type of USER_INPUT) win.addEventListener(type, done, { passive: true });
    this.stop = done;
  }
}
