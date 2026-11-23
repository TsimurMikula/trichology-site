import {
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { catalogGroups } from '../../../domain/collection';
import {
  type FacetSelection,
  type SortOrder,
  facetView,
  parseSelection,
  parseSort,
  selectionParams,
  sortParam,
  sortProducts,
  toggleOption,
} from '../../../domain/facets';
import { featuredFirst } from '../../../domain/featured';
import { plural } from '../../../domain/pricing';
import { Catalog } from '../core/catalog';
import { collections } from '../core/collections-data';
import { Content } from '../core/content';
import { ScrollRestore } from '../core/scroll-restore';
import { facets } from '../core/facets-data';
import { ProductCard } from './product-card';

const ITEMS: [string, string, string] = ['товар', 'товара', 'товаров'];

/**
 * Все товары с фильтрами (N105, ADR 0010): каталог /tovary и блок «Все товары» главной — одно и то же.
 * Логика — `domain/facets`; здесь только выбор в адресе (`?tip=…&zadacha=…&brend=…`) и вывод.
 * На телефоне фильтры — панель снизу (`<dialog>`), на компьютере — ряды чипов над товарами (CSS).
 */
@Component({
  selector: 'app-product-browser',
  imports: [ProductCard],
  templateUrl: './product-browser.html',
  // Чем пользуется покупатель — пальцем / мышью или клавиатурой: рамка фокуса у порядка только с клавиатуры (N120)
  host: {
    '(pointerdown)': 'sortByPointer.set(true)',
    '(keydown)': 'sortByPointer.set(false)',
  },
})
export class ProductBrowser {
  /** Уровень заголовков групп: 2 — в каталоге, 3 — внутри блока главной (там h2 — заголовок блока). */
  readonly level = input<2 | 3>(2);

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly catalog = inject(Content).site.catalog;
  private readonly facets = facets;
  private readonly products = inject(Catalog).products;
  private readonly sheet = viewChild<ElementRef<HTMLDialogElement>>('sheet');
  private readonly close = viewChild<ElementRef<HTMLButtonElement>>('close');
  /** Группы, которые покупатель сам раскрыл или свернул (телефон); остальные — по `open` из facets.json и выбору. */
  private readonly expanded = signal<Readonly<Record<string, boolean>>>({});

  /** Пререндер не знает адреса: до показа — ничего не выбрано, выбор из адреса — после (как `?kol=`). */
  protected readonly selection = signal<FacetSelection>(parseSelection(this.facets, {}));
  protected readonly view = computed(() => facetView(this.facets, this.products, this.selection()));
  /** Порядок `?sort=` (N120): как и выбор — из адреса после показа. */
  protected readonly sort = signal<SortOrder>('rekomenduem');
  /** Список порядка открыли пальцем или мышью — без рамки фокуса; с клавиатуры — с рамкой (N120). */
  protected readonly sortByPointer = signal(false);
  private readonly featured = inject(Content).featured;
  /**
   * «Рекомендуем» — группы по типу, товары акцента (N107) первыми в каждой; акцент выключен — порядок файла.
   * По цене — один список без заголовков (N120): самое дешёвое видно сразу, тип сужают фильтром.
   */
  protected readonly groups = computed(() => {
    const products = featuredFirst(this.view().products, this.featured);
    if (this.sort() === 'rekomenduem')
      return catalogGroups(this.catalog.groups, collections, products);
    return products.length > 0
      ? [{ title: '', products: sortProducts(products, this.sort()) }]
      : [];
  });
  protected readonly total = computed(() => this.view().products.length);
  protected readonly picked = computed(() => this.view().chips.length);
  protected readonly found = computed(
    () => `${String(this.total())} ${plural(this.total(), ITEMS)}`,
  );

  constructor() {
    inject(ScrollRestore); // «Назад» к товару из сетки — без мелькания подвала (N108)
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      // «Назад» и ссылка с параметрами: выбор всегда из адреса
      const sub = this.route.queryParamMap.subscribe((map) => {
        this.selection.set(
          parseSelection(this.facets, Object.fromEntries(map.keys.map((k) => [k, map.get(k)]))),
        );
        this.sort.set(parseSort(map.get('sort')));
      });
      destroyRef.onDestroy(() => {
        sub.unsubscribe();
      });
      // Нажатие мимо панели (на затемнение) закрывает её: событие приходит на сам dialog
      const sheet = this.sheet()?.nativeElement;
      sheet?.addEventListener('click', (event) => {
        if (event.target === sheet) sheet.close();
      });
    });
  }

  protected toggle(key: string, id: string): void {
    this.go(toggleOption(this.facets, this.selection(), key, id));
  }

  protected reset(): void {
    this.go(parseSelection(this.facets, {}));
  }

  /** Смена порядка — тоже в адрес: своя запись в истории, выбор фильтров остаётся. */
  protected setSort(event: Event): void {
    const sort = parseSort((event.target as HTMLSelectElement).value);
    this.sort.set(sort);
    this.navigate({ sort: sortParam(sort) });
  }

  /** Раскрыта ли группа на телефоне: как решил покупатель; иначе — главная (`open`) или в ней что-то выбрано. */
  protected isOpen(key: string): boolean {
    return (
      this.expanded()[key] ??
      (this.facets.find((f) => f.key === key)?.open === true ||
        (this.selection()[key]?.length ?? 0) > 0)
    );
  }

  protected toggleGroup(key: string): void {
    this.expanded.update((state) => ({ ...state, [key]: !this.isOpen(key) }));
  }

  /** Выбранное в группе — подписью в её строке («Для роста, Жирная кожа головы»). */
  protected pickedIn(key: string): string {
    return this.view()
      .chips.filter((chip) => chip.key === key)
      .map((chip) => chip.title)
      .join(', ');
  }

  /**
   * Фокус — на «Закрыть»: иначе браузер ставит его на первый вариант внутри панели.
   * После нажатия пальцем рамки не видно (`:focus-visible`), с клавиатуры — видно.
   */
  protected openSheet(): void {
    this.sheet()?.nativeElement.showModal();
    this.close()?.nativeElement.focus();
  }

  protected closeSheet(): void {
    this.sheet()?.nativeElement.close();
  }

  /** Новый выбор — в адрес: своя запись в истории («Назад» отменяет), страница не прыгает наверх. */
  private go(selection: FacetSelection): void {
    this.selection.set(selection);
    this.navigate(selectionParams(this.facets, selection));
  }

  private navigate(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      scroll: 'manual',
    });
  }
}
