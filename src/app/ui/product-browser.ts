import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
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
  type Facet,
  type FacetSelection,
  type SortOrder,
  facetView,
  isFilteredAddress,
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
import { Seo } from '../core/seo';
import { facets } from '../core/facets-data';
import { ProductCard } from './product-card';

const ITEMS: [string, string, string] = ['товар', 'товара', 'товаров'];
/** Та же граница, что в product-browser.css: от неё фильтры — колонкой слева. */
const WIDE = '(width >= 900px)';

/**
 * Все товары с фильтрами (N105, ADR 0010, вид — N127): каталог /tovary и блок «Все товары» главной — одно и то же.
 * Логика — `domain/facets`; здесь только выбор в адресе (`?tip=…&zadacha=…&brend=…`) и вывод.
 * На телефоне — липкая строка чипов групп и панель снизу (`<dialog>`), на компьютере тот же закрытый
 * `<dialog>` — липкая колонка слева (CSS).
 */
@Component({
  selector: 'app-product-browser',
  imports: [ProductCard],
  templateUrl: './product-browser.html',
  // Чем пользуется покупатель — пальцем / мышью или клавиатурой: рамка фокуса у порядка только с клавиатуры (N120)
  host: {
    class: 'pb', // префикс правил в product-browser.css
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
  private readonly seo = inject(Seo);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly sheet = viewChild<ElementRef<HTMLDialogElement>>('sheet');
  private readonly close = viewChild<ElementRef<HTMLButtonElement>>('close');
  private readonly results = viewChild<ElementRef<HTMLElement>>('results');
  /** Чем открыли панель: после закрытия фокус — на него. */
  private opener: HTMLElement | null = null;
  /** До загрузки скриптов флажки, чипы и порядок неактивны: в пререндере они не работают (N127). */
  protected readonly ready = signal(false);
  /** Группа, чью панель открыли чипом; null — все группы (и колонка на компьютере). */
  private readonly sheetKey = signal<string | null>(null);
  /** Длинные группы колонки (`fold`), раскрытые покупателем. */
  private readonly unfolded = signal<ReadonlySet<string>>(new Set());
  /** Группы, которые покупатель сам раскрыл или свернул (телефон); остальные — по `open` из facets.json и выбору. */
  private readonly expanded = signal<Readonly<Record<string, boolean>>>({});

  /** Пререндер не знает адреса: до показа — ничего не выбрано, выбор из адреса — после (как `?kol=`). */
  protected readonly selection = signal<FacetSelection>(parseSelection(this.facets, {}));
  protected readonly view = computed(() => facetView(this.facets, this.products, this.selection()));
  protected readonly single = computed(() =>
    this.view().facets.find((f) => f.key === this.sheetKey()),
  );
  /** Группы в панели и колонке: одна, если открыли чипом, иначе все. */
  protected readonly shown = computed(() => {
    const one = this.single();
    return one ? [one] : this.view().facets;
  });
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
      this.ready.set(true);
      // «Назад» и ссылка с параметрами: выбор всегда из адреса
      const sub = this.route.queryParamMap.subscribe((map) => {
        this.selection.set(
          parseSelection(this.facets, Object.fromEntries(map.keys.map((k) => [k, map.get(k)]))),
        );
        this.sort.set(parseSort(map.get('sort')));
        this.seo.robots(isFilteredAddress(this.router.url));
      });
      destroyRef.onDestroy(() => {
        sub.unsubscribe();
      });
      // Нажатие мимо панели (на затемнение) закрывает её: событие приходит на сам dialog
      const sheet = this.sheet()?.nativeElement;
      sheet?.addEventListener('click', (event) => {
        if (event.target === sheet) sheet.close();
      });
      // Любое закрытие («×», «Показать», Esc, затемнение): все группы снова на месте, фокус — на нажатый чип
      sheet?.addEventListener('close', () => {
        this.sheetKey.set(null);
        this.reveal();
        this.opener?.focus({ preventScroll: true });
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

  /** Вариант под кнопкой «Все бренды» — только в колонке компьютера (CSS); выбранный виден всегда. */
  protected isFolded(key: string, index: number, selected: boolean): boolean {
    const after = this.foldOf(key)?.after;
    return after !== undefined && index >= after && !selected && !this.unfolded().has(key);
  }

  protected foldOf(key: string): Facet['fold'] {
    return this.facets.find((f) => f.key === key)?.fold;
  }

  protected isUnfolded(key: string): boolean {
    return this.unfolded().has(key);
  }

  /** Раскрыть все варианты группы; фокус — на первый из открывшихся. */
  protected unfold(key: string, { currentTarget }: Event): void {
    const first = (currentTarget as HTMLElement)
      .closest('fieldset')
      ?.querySelector<HTMLInputElement>('li.folded input:not(:disabled)');
    this.unfolded.update((keys) => new Set(keys).add(key));
    afterNextRender(
      () => {
        first?.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * Выбрали, пролистав мимо начала товаров (липкая колонка или строка чипов), — показать начало.
   * Пока открыта панель, страницу не двигаем: это сделает её закрытие.
   */
  private reveal(): void {
    if (this.sheet()?.nativeElement.open) return;
    const start = window.matchMedia(WIDE).matches ? this.results()?.nativeElement : this.host;
    if (start && start.getBoundingClientRect().top < 0) {
      start.scrollIntoView({ behavior: 'instant', block: 'start' });
    }
  }

  /** Подпись чипа группы для чтения с экрана («Тип: Шампуни»); ничего не выбрано — сама подпись чипа. */
  protected chipLabel(key: string, title: string): string | null {
    const names = this.pickedIn(key);
    return names ? `${title}: ${names}` : null;
  }

  /**
   * Фокус — на «Закрыть»: иначе браузер ставит его на первый вариант внутри панели.
   * После нажатия пальцем рамки не видно (`:focus-visible`), с клавиатуры — видно.
   */
  protected openSheet({ currentTarget }: Event, key: string | null = null): void {
    this.opener = currentTarget as HTMLElement;
    this.sheetKey.set(key);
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
    this.reveal();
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
