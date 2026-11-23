import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { photoProblem, validateReview, type ReviewErrors } from '../../../../domain/review';
import { Catalog } from '../../core/catalog';
import { Content } from '../../core/content';
import { Seo } from '../../core/seo';
import { mountTurnstile, type TurnstileHandle } from '../order/turnstile';

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Форма отзыва /otzyv (тикет 11): покупатель приходит по ссылке от магазина, `?tovar=<slug>` выбирает товар. */
@Component({
  selector: 'app-review',
  templateUrl: './review.html',
})
export class ReviewPage {
  private readonly content = inject(Content);
  private readonly catalog = inject(Catalog);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly site = this.content.site;
  protected readonly telegramUrl = this.content.telegramUrl;
  protected readonly products = [...this.catalog.products].sort((a, b) =>
    a.name.localeCompare(b.name, 'ru'),
  );
  protected readonly ratings = [5, 4, 3, 2, 1];

  protected readonly name = signal('');
  protected readonly productId = signal('');
  protected readonly rating = signal('');
  protected readonly weeks = signal('');
  protected readonly text = signal('');
  protected readonly contact = signal('');
  /** Ловушка для ботов: человек это поле не видит. */
  protected readonly website = signal('');
  protected readonly photos = signal<File[]>([]);

  protected readonly errors = signal<ReviewErrors & { photos?: string }>({});
  protected readonly sending = signal(false);
  protected readonly sent = signal(false);
  protected readonly problem = signal('');

  private captchaToken: string | null = null;
  private captcha: TurnstileHandle | null = null;
  private readonly captchaBox = viewChild<ElementRef<HTMLElement>>('captcha');

  constructor() {
    inject(Seo).set({
      title: `Отзыв — ${this.site.name}`,
      description: 'Оставьте отзыв о средстве.',
      path: '/otzyv',
      noindex: true,
    });
    afterNextRender(() => {
      const slug = new URLSearchParams(window.location.search).get('tovar') ?? '';
      const product = this.catalog.bySlug(slug);
      if (product) this.productId.set(product.id);
    });
    effect(() => {
      const box = this.captchaBox()?.nativeElement;
      if (!box || this.captcha) return;
      this.captcha = mountTurnstile(box, this.site.turnstileSiteKey, (token) => {
        this.captchaToken = token;
      });
    });
    inject(DestroyRef).onDestroy(() => this.captcha?.destroy());
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** Ввод в поле: значение + убрать его ошибку (человек уже исправляет). */
  protected edit(field: keyof ReviewErrors, target: { set(v: string): void }, event: Event): void {
    target.set(this.value(event));
    if (this.errors()[field]) {
      this.dropError(field);
    }
  }

  protected pickPhotos(event: Event): void {
    const files = Array.from((event.target as HTMLInputElement).files ?? []);
    const bad = files.find((f) => !PHOTO_TYPES.includes(f.type));
    const problem = bad ? 'Подойдут фото JPEG, PNG или WebP' : photoProblem(files);
    this.dropError('photos');
    if (problem) this.errors.update((errors) => ({ ...errors, photos: problem }));
    this.photos.set(problem ? [] : files);
    if (problem) (event.target as HTMLInputElement).value = '';
  }

  private dropError(field: keyof ReviewErrors | 'photos'): void {
    this.errors.update((errors) =>
      Object.fromEntries(Object.entries(errors).filter(([key]) => key !== field)),
    );
  }

  protected async submit(): Promise<void> {
    if (this.sending()) return;
    this.problem.set('');
    const fields = {
      name: this.name(),
      productId: this.productId(),
      rating: this.rating(),
      weeks: this.weeks(),
      text: this.text(),
      contact: this.contact(),
    };
    const checked = validateReview(fields, this.catalog.products);
    if (!checked.ok) {
      this.errors.update(({ photos }) => ({ ...checked.fields, ...(photos ? { photos } : {}) }));
      this.focusFirst(checked.fields);
      return;
    }
    if (this.errors().photos) return;

    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    body.set('website', this.website());
    body.set('captchaToken', this.captchaToken ?? '');
    for (const file of this.photos()) body.append('photos', file);

    this.sending.set(true);
    try {
      await this.handle(await fetch('/api/review', { method: 'POST', body }));
    } catch {
      this.problem.set('unavailable');
    } finally {
      this.sending.set(false);
      this.captcha?.reset();
    }
  }

  private async handle(response: Response): Promise<void> {
    switch (response.status) {
      case 201:
        this.sent.set(true);
        return;
      case 400: {
        const { fields } = (await response.json()) as { fields?: ReviewErrors };
        this.errors.set(fields ?? { form: 'Проверьте поля и отправьте ещё раз' });
        this.focusFirst(fields ?? {});
        return;
      }
      case 403:
        this.problem.set('captcha');
        return;
      case 413:
        this.errors.set({ photos: 'Фото слишком тяжёлые — каждое не больше 5 МБ' });
        return;
      default:
        this.problem.set('unavailable');
    }
  }

  private focusFirst(fields: ReviewErrors & { photos?: string }): void {
    const first = (['name', 'productId', 'rating', 'weeks', 'text', 'contact'] as const).find(
      (f) => fields[f],
    );
    this.host.nativeElement.querySelector<HTMLElement>(`#review-${first ?? 'name'}`)?.focus();
  }
}
