import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
  type WritableSignal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  formatPhone,
  normalizePhone,
  validateOrder,
  type FieldErrors,
  type OrderField,
} from '../../../../domain/order';
import {
  formatAmount,
  formatPrice,
  itemsText,
  orderable,
  orderTotal,
  packView,
  pickPack,
  toFreeDelivery,
  unitsLabel,
} from '../../../../domain/pricing';
import { parseEntryParams } from '../../../../domain/entry';
import { fill } from '../../../../domain/text';
import { Analytics } from '../../core/analytics';
import { Attribution } from '../../core/attribution';
import { BrowserStorage } from '../../core/browser-storage';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { deliveryWhen } from '../../core/delivery-when';
import { Draft, LAST_ORDER_KEY } from '../../core/draft';
import { features, messages, promos } from '../../core/order-data';
import { Seo } from '../../core/seo';
import { StickyBar } from '../../ui/sticky-bar';
import { OfficePicker, type PickedOffice } from './office-picker';
import { mountTurnstile, type TurnstileHandle } from './turnstile';

/** Что видит покупатель после ответа сервера (server.md §6). */
type Problem =
  | { kind: 'price'; total: string }
  | { kind: 'gone'; names: string }
  | { kind: 'rate' }
  | { kind: 'offline'; text: string };

/** Оформление заказа /zakaz: позиции из черновика, получатель, отделение, промокод, итог. */
@Component({
  selector: 'app-order',
  imports: [OfficePicker, RouterLink, StickyBar],
  templateUrl: './order.html',
})
export class Order {
  private readonly content = inject(Content);
  private readonly catalog = inject(Catalog);
  private readonly draft = inject(Draft);
  private readonly storage = inject(BrowserStorage);
  private readonly analytics = inject(Analytics);
  private readonly attribution = inject(Attribution);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly site = this.content.site;
  protected readonly delivery = this.content.delivery;
  protected readonly features = features;
  protected readonly telegramUrl = this.content.telegramUrl;
  protected readonly viberUrl = this.content.viberUrl;
  /** В HTML — «за 2–4 дня»; точные даты — после показа (пререндер замораживает время). */
  protected readonly when = deliveryWhen(this.delivery);

  /** Черновик читается после показа: в HTML пререндера его нет. */
  protected readonly ready = signal(false);

  protected readonly name = signal('');
  protected readonly phone = signal('');
  protected readonly city = signal('');
  protected readonly index = signal('');
  protected readonly promo = signal('');
  protected readonly remind = signal(true);
  /** Ловушка для ботов: человек это поле не видит. */
  protected readonly website = signal('');

  protected readonly errors = signal<FieldErrors>({});
  protected readonly sending = signal(false);
  protected readonly problem = signal<Problem | null>(null);
  protected readonly dropped = signal('');
  /** Сумма от сервера после «цена обновилась» (409) — для тех же позиций и промокода. */
  private readonly confirmedTotal = signal<{ total: number; for: string } | null>(null);
  private captchaToken: string | null = null;
  private captcha: TurnstileHandle | null = null;
  private readonly captchaBox = viewChild<ElementRef<HTMLElement>>('captcha');

  private readonly shop = {
    products: this.catalog.products,
    delivery: this.delivery,
    promos,
  };

  /** Только позиции, которые можно заказать (черновик мог пережить смену прайса). */
  private readonly lines = computed(() =>
    this.draft.lines().filter((line) => orderable(line, this.catalog.products)),
  );

  /** Что именно подтвердил сервер: сменились позиции или промокод — его сумма уже не годится. */
  private readonly orderKey = computed(() => JSON.stringify([this.lines(), this.promo().trim()]));

  protected readonly total = computed(() =>
    orderTotal({ lines: this.lines(), promo: this.promo() }, this.shop),
  );

  protected readonly rows = computed(() =>
    this.total().lines.map((line) => {
      const product = this.catalog.byId(line.productId);
      return {
        ...line,
        unitsText: product ? unitsLabel(line.units, product.unitNames) : String(line.units),
        price: formatPrice(line.price),
        packs: (product?.packs ?? []).map((pack) => ({
          units: pack.units,
          label: `${unitsLabel(pack.units, product?.unitNames ?? ['шт.', 'шт.', 'шт.'])} — ${formatPrice(product ? packView(product, pack).price : 0)}`,
        })),
      };
    }),
  );

  /** «До бесплатной доставки N BYN» — сумма товаров после скидки до порога. */
  protected readonly toFree = computed(() => {
    const { goods, discount } = this.total();
    return toFreeDelivery(goods - discount, this.delivery);
  });

  protected readonly empty = computed(() => this.ready() && this.lines().length === 0);
  protected readonly toPay = computed(() => {
    const confirmed = this.confirmedTotal();
    return confirmed?.for === this.orderKey() ? confirmed.total : this.total().total;
  });

  protected readonly promoNote = computed(() => {
    const { promo, discount } = this.total();
    if (!promo) return '';
    switch (promo.status) {
      case 'applied':
        return discount > 0 ? `Скидка ${formatPrice(discount)}` : 'Промокод принят';
      case 'unknown':
        return 'Промокод не найден — заказ уйдёт без скидки';
      case 'inactive':
        return 'Промокод больше не действует — заказ уйдёт без скидки';
      case 'below-min':
        return 'Скидка по этому промокоду — от большей суммы';
    }
  });

  protected readonly formatPrice = formatPrice;
  /** Откуда добавить ещё товар: страница, с которой пришёл покупатель; нет её — каталог. */
  /**
   * «Добавить ещё товар»: с витрины, главной или подборки — обратно туда (там другие товары);
   * с карточки и из подбора — в каталог: там только этот товар или подбор с начала (N61).
   */
  protected readonly addMoreHref = computed(() => {
    const entry = this.draft.entry();
    return entry === null || entry.startsWith('/tovar/') || entry === '/podbor' ? '/tovary' : entry;
  });

  constructor() {
    inject(Seo).set({
      title: `Оформление заказа — ${this.site.name}`,
      description: 'Оплата на почте при получении.',
      path: '/zakaz',
      noindex: true,
    });

    afterNextRender(() => {
      this.draft.load();
      this.orderFromUrl();
      this.promoFromLink();
      const gone = this.draft.keepAvailable(this.catalog.products);
      if (gone.length > 0) {
        this.dropped.set(
          `Убрали из заказа то, чего сейчас нет: ${gone.map((p) => p.name).join(', ')}.`,
        );
      }
      this.ready.set(true);
      if (this.lines().length > 0) this.analytics.track('begin_checkout');
    });
    // Блок капчи появляется, только когда в заказе есть позиции (после чтения черновика).
    effect(() => {
      const box = this.captchaBox()?.nativeElement;
      if (!box || this.captcha) return;
      this.captcha = mountTurnstile(box, this.site.turnstileSiteKey, (token) => {
        this.captchaToken = token;
      });
    });
    inject(DestroyRef).onDestroy(() => this.captcha?.destroy());
  }

  /** Пришли ссылкой «Заказать» до загрузки скриптов (или из рекламы): ?tovar=<id>&kol=<штук>. */
  private orderFromUrl(): void {
    const params = new URLSearchParams(window.location.search);
    const product = this.catalog.byId(params.get('tovar') ?? '');
    if (!product) return;
    const { kol } = parseEntryParams(window.location.search);
    this.draft.put(
      { productId: product.id, units: pickPack(product, kol).units },
      `/tovar/${product.slug}`,
    );
    void this.router.navigate(['/zakaz'], { replaceUrl: true });
  }

  /** Код из ссылки рекламы (`?promo=`) — в поле промокода, если покупатель его ещё не вводил. */
  private promoFromLink(): void {
    const code = this.attribution.promo();
    if (features.promo && code && this.promo() === '') this.promo.set(code);
  }

  /** Ввод в поле: значение + убрать его ошибку (покупатель уже исправляет). */
  protected edit(field: OrderField, target: WritableSignal<string>, event: Event): void {
    target.set(this.value(event));
    if (this.errors()[field]) {
      this.errors.update((errors) =>
        Object.fromEntries(Object.entries(errors).filter(([k]) => k !== field)),
      );
    }
  }

  /** Выбрали отделение в списке: город и индекс подставляются сами, их ошибки снимаются. */
  protected pickOffice({ city, index }: PickedOffice): void {
    this.city.set(city);
    this.index.set(index);
    this.errors.update((errors) =>
      Object.fromEntries(Object.entries(errors).filter(([k]) => k !== 'city' && k !== 'index')),
    );
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  /** Телефон после ввода — в привычном виде: +375 29 123-45-67. */
  protected tidyPhone(): void {
    const result = normalizePhone(this.phone());
    if (result.ok) this.phone.set(formatPhone(result.phone));
  }

  protected remove(productId: string): void {
    this.draft.remove(productId);
  }

  protected setUnits(productId: string, event: Event): void {
    this.draft.setUnits(productId, Number(this.value(event)));
  }

  protected async submit(): Promise<void> {
    if (this.sending()) return;
    this.problem.set(null);
    const request = {
      clientOrderId: this.draft.clientOrderId(),
      lines: this.lines(),
      recipient: { name: this.name(), phone: this.phone() },
      office: { city: this.city(), index: this.index() },
      promo: this.promo(),
      remindRefill: features.remindRefill && this.remind(),
      attribution: this.attribution.forOrder(this.draft.entry()),
      clientTotal: this.toPay(),
      captchaToken: this.captchaToken,
      website: this.website(),
    };
    const checked = validateOrder(request, this.catalog.products);
    if (!checked.ok) {
      this.showErrors(checked.fields);
      return;
    }
    this.errors.set({});
    this.sending.set(true);
    try {
      const response = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      await this.handle(response);
    } catch {
      this.offline();
    } finally {
      this.sending.set(false);
      this.captcha?.reset();
    }
  }

  private async handle(response: Response): Promise<void> {
    switch (response.status) {
      case 200:
      case 201: {
        const { number, total } = (await response.json()) as { number: string; total: number };
        this.storage.write('session', LAST_ORDER_KEY, { number, total });
        this.analytics.track('order_placed', { number, value: total / 100 });
        this.draft.clear();
        await this.router.navigate(['/spasibo'], { queryParams: { n: number } });
        return;
      }
      case 400: {
        const { fields } = (await response.json()) as { fields?: FieldErrors };
        this.showErrors(fields ?? { form: 'Проверьте поля выше и нажмите «Заказать» ещё раз' });
        return;
      }
      case 409: {
        const { total } = (await response.json()) as { total: number };
        this.confirmedTotal.set({ total, for: this.orderKey() });
        this.problem.set({ kind: 'price', total: formatPrice(total) });
        return;
      }
      case 422: {
        const { productIds } = (await response.json()) as { productIds: string[] };
        const names = productIds.map((id) => this.catalog.byId(id)?.name ?? id).join(', ');
        for (const id of productIds) this.draft.remove(id);
        this.problem.set({ kind: 'gone', names });
        return;
      }
      case 429:
        this.problem.set({ kind: 'rate' });
        return;
      default:
        this.offline();
    }
  }

  /** Сайт не принял заказ (503 или нет сети): готовый текст для магазина в Telegram. */
  private offline(): void {
    const total = this.total();
    const text = fill(messages.fallback, {
      shop: this.site.name,
      number: '',
      items: itemsText(total.lines),
      total: formatAmount(this.toPay()),
      name: this.name().trim(),
      phone: this.phone().trim(),
      city: this.city().trim(),
      index: this.index().trim(),
    }).trim();
    this.problem.set({ kind: 'offline', text });
  }

  protected async copyAndOpenTelegram(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // нет доступа к буферу — текст виден на странице, его можно выделить
    }
    window.open(this.telegramUrl, '_blank', 'noopener');
  }

  private showErrors(fields: FieldErrors): void {
    this.errors.set(fields);
    const first = (['lines', 'name', 'phone', 'city', 'index', 'promo'] as const).find(
      (f) => fields[f],
    );
    if (first === 'promo')
      this.host.nativeElement.querySelector('details')?.setAttribute('open', '');
    this.host.nativeElement.querySelector<HTMLElement>(`#order-${first ?? 'name'}`)?.focus();
  }
}
