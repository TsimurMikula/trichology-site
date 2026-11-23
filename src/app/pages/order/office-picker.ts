import { Component, computed, effect, input, output, signal } from '@angular/core';
import {
  MIN_QUERY,
  findOffices,
  localityLabel,
  officeLabel,
  parseOffices,
  type Office,
} from '../../../../domain/offices';

/** Список отделений грузится один раз за визит — и только когда покупатель начал вводить город. */
let loading: Promise<Office[] | null> | null = null;
const loadOffices = (): Promise<Office[] | null> =>
  (loading ??= fetch('/data/belpost-offices.json')
    .then((response) => (response.ok ? response.json() : null))
    .then(parseOffices)
    .catch(() => null)
    .then((offices) => {
      // Не вышло — в следующий раз попробуем снова (покупатель мог быть без сети).
      if (!offices) loading = null;
      return offices;
    }));

export interface PickedOffice {
  city: string;
  index: string;
}

/**
 * Выбор отделения Белпочты по городу (тикет 13). Под полем «Город»: набрали два знака — под полем
 * список отделений этого города (индекс и адрес). Выбрали — город и индекс подставились в форму.
 * Нет списка, нет сети или города — молчит: остаются обычные поля.
 */
@Component({
  selector: 'app-office-picker',
  template: `@if (found(); as list) {
    @if (list.offices.length > 0) {
      <div class="field">
        <label for="order-office">Отделение Белпочты</label>
        <select
          id="order-office"
          class="pack"
          aria-describedby="order-office-hint"
          (change)="choose($event)"
        >
          <option value="">Выберите отделение ({{ list.offices.length + list.more }})</option>
          @for (group of groups(); track group.label) {
            <optgroup [label]="group.label">
              @for (office of group.offices; track office.index + office.address) {
                <option
                  [value]="office.index + '|' + office.locality"
                  [selected]="office.index === index()"
                >
                  {{ label(office) }}
                </option>
              }
            </optgroup>
          }
        </select>
        <p class="hint" id="order-office-hint" aria-live="polite">
          @if (list.more > 0) {
            Показали {{ list.offices.length }} из {{ list.offices.length + list.more }} — уточните
            название.
          } @else {
            Выберите — индекс подставится сам.
          }
        </p>
      </div>
    } @else {
      <p class="hint" aria-live="polite">
        Такого города в списке нет — введите индекс сами или уточним в Telegram.
      </p>
    }
  }`,
})
export class OfficePicker {
  /** Что набрано в поле «Город». */
  readonly query = input.required<string>();
  /** Индекс из формы — чтобы выбранное отделение оставалось выбранным. */
  readonly index = input.required<string>();
  readonly picked = output<PickedOffice>();

  private readonly offices = signal<Office[] | null>(null);

  protected readonly found = computed(() => {
    const offices = this.offices();
    return offices && this.query().trim().length >= MIN_QUERY
      ? findOffices(offices, this.query())
      : null;
  });

  /** По населённым пунктам: одноимённые деревни разных районов не путаются. */
  protected readonly groups = computed(() => {
    const groups = new Map<string, Office[]>();
    for (const office of this.found()?.offices ?? []) {
      const label = localityLabel(office);
      groups.set(label, [...(groups.get(label) ?? []), office]);
    }
    return [...groups].map(([label, offices]) => ({ label, offices }));
  });

  protected readonly label = officeLabel;

  constructor() {
    effect(() => {
      if (this.query().trim().length < MIN_QUERY || this.offices()) return;
      void loadOffices().then((offices) => {
        this.offices.set(offices);
      });
    });
  }

  protected choose(event: Event): void {
    const [index, city] = (event.target as HTMLSelectElement).value.split('|');
    if (index && city) this.picked.emit({ city, index });
  }
}
