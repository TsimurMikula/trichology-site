import { Injectable, inject, signal } from '@angular/core';
import { orderable, type OrderLine } from '../../../domain/pricing';
import type { Product } from '../../../domain/schema';
import { Analytics } from './analytics';
import { BrowserStorage } from './browser-storage';

/** Ключ с версией: сменится форма черновика — старый просто не прочитается. */
const KEY = 'gustota.draft.v1';

/** sessionStorage: номер и сумма принятого заказа для «Заказ принят». */
export const LAST_ORDER_KEY = 'gustota.lastOrder';

interface Stored {
  lines: OrderLine[];
  clientOrderId: string;
  entry: string | null;
}

const newId = (): string =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const isLine = (x: unknown): x is OrderLine =>
  typeof x === 'object' &&
  x !== null &&
  typeof (x as OrderLine).productId === 'string' &&
  Number.isInteger((x as OrderLine).units);

const parse = (raw: unknown): Stored | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const { lines, clientOrderId, entry } = raw as Partial<Stored>;
  if (!Array.isArray(lines) || typeof clientOrderId !== 'string') return null;
  return {
    lines: lines.filter(isLine),
    clientOrderId,
    entry: typeof entry === 'string' ? entry : null,
  };
};

/**
 * Черновик заказа: позиции до отправки, живёт в браузере. `clientOrderId` — новый при любой смене
 * позиций и после успешного заказа: повторное нажатие «Заказать» не создаёт второй заказ.
 */
@Injectable({ providedIn: 'root' })
export class Draft {
  private readonly storage = inject(BrowserStorage);
  private readonly analytics = inject(Analytics);
  private readonly state = signal<Stored>({ lines: [], clientOrderId: newId(), entry: null });
  private loaded = false;

  readonly lines = () => this.state().lines;
  readonly clientOrderId = () => this.state().clientOrderId;
  /** Страница, с которой положили товар, — источник заказа до задачи 04. */
  readonly entry = () => this.state().entry;

  /** Прочитать из браузера. Вызывать после показа страницы. */
  load(): void {
    if (this.loaded) return;
    this.loaded = true;
    const stored = parse(this.storage.read('local', KEY));
    if (stored) this.state.set(stored);
  }

  /** Товар в заказ: один товар — одна позиция, повтор меняет фасовку. */
  put(line: OrderLine, entry: string): void {
    this.load();
    const lines = [...this.lines().filter((l) => l.productId !== line.productId), line];
    this.save({ lines, clientOrderId: newId(), entry });
  }

  /** «В заказ» с кнопки: событие `add_to_order` + `put`. */
  add(line: OrderLine, entry: string): void {
    this.analytics.track('add_to_order', { productId: line.productId, units: line.units });
    this.put(line, entry);
  }

  /** Сменить фасовку позиции (1 / 3 / 6): новая сумма — новый `clientOrderId`. */
  setUnits(productId: string, units: number): void {
    this.update(this.lines().map((l) => (l.productId === productId ? { ...l, units } : l)));
  }

  remove(productId: string): void {
    this.update(this.lines().filter((l) => l.productId !== productId));
  }

  /** Выбросить позиции с исчезнувшим, скрытым или закончившимся товаром; вернуть выброшенные. */
  keepAvailable(products: readonly Product[]): Product[] {
    const dropped: Product[] = [];
    const kept = this.lines().filter((line) => {
      const ok = orderable(line, products);
      const product = products.find((p) => p.id === line.productId);
      if (!ok && product) dropped.push(product);
      return ok;
    });
    if (kept.length !== this.lines().length) this.update(kept);
    return dropped;
  }

  /** После принятого заказа — пусто и новый clientOrderId. */
  clear(): void {
    this.save({ lines: [], clientOrderId: newId(), entry: null });
  }

  private update(lines: OrderLine[]): void {
    this.save({ ...this.state(), lines, clientOrderId: newId() });
  }

  private save(next: Stored): void {
    this.state.set(next);
    this.storage.write('local', KEY, next);
  }
}
