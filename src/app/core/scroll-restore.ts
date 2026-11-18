import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { Router, Scroll } from '@angular/router';

/** Сколько ждём, пока дорисуется отложенное (блок «Все товары» главной, выбор фильтров из адреса). */
const WAIT_MS = 3000;
/** Действия покупателя, после которых прокрутку больше не трогаем. */
const USER_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * «Назад» к прежнему месту, даже если страница ниже ещё не дорисована (N107).
 * Роутер ставит прокрутку сразу после перехода; на главной сетка «Все товары» — отложенный кусок (`@defer`),
 * страница в этот момент короче, и прокрутка упиралась в подвал. Здесь при возврате ниже начала страницы
 * `pending` = true (блок-обёртка по нему рисует отложенное сразу), а по мере роста страницы докручиваем.
 * Покупатель сам тронул экран или прошло 3 с — перестаём.
 * Не в стартовом коде всего сайта (подбор упирается в лимит 110 КБ): создаёт страница из блоков при переходе —
 * раньше события прокрутки роутера, которое приходит после отрисовки.
 */
@Injectable({ providedIn: 'root' })
export class ScrollRestore {
  /** Идёт возврат «Назад» ниже начала страницы: отложенные блоки рисовать сразу. */
  readonly pending = signal(false);

  private readonly window = inject(DOCUMENT).defaultView;
  private stop: (() => void) | null = null;

  constructor() {
    if (!this.window) return; // пререндер: прокрутки нет
    inject(Router).events.subscribe((event) => {
      if (event instanceof Scroll) {
        this.stop?.();
        if (event.position) this.restore(event.position[1]);
      }
    });
  }

  private restore(top: number): void {
    const win = this.window;
    // Наверх роутер вернёт сам: отложенное выше места не стоит
    if (!win || top <= 0) return;
    // Короткая отложенная сетка (с фильтром) может не удлинять страницу «до места», но стоит выше него —
    // поэтому рисуем отложенное при любом возврате ниже начала и докручиваем, пока страница меняется.
    this.pending.set(true);
    const timer = win.setTimeout(() => {
      done();
    }, WAIT_MS);
    const observer = new ResizeObserver(() => {
      win.scrollTo(0, top);
    });
    observer.observe(win.document.body);
    const done = () => {
      win.clearTimeout(timer);
      observer.disconnect();
      for (const type of USER_INPUT) win.removeEventListener(type, done);
      this.pending.set(false);
      this.stop = null;
    };
    for (const type of USER_INPUT) win.addEventListener(type, done, { passive: true });
    this.stop = done;
  }
}
