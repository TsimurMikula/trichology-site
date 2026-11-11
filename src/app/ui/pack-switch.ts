import { Component, input, model } from '@angular/core';

export interface PackOption {
  /** «3 флакона» */
  label: string;
  /** Подпись под названием: «курс 3 мес.», «выгоднее» или цена. */
  caption: string;
}

let nextId = 0;

/** Переключатель фасовки 1 / 3 / 6: настоящие radio, блоки одной высоты — вёрстка не прыгает. */
@Component({
  selector: 'app-pack-switch',
  templateUrl: './pack-switch.html',
  styleUrl: './pack-switch.css',
})
export class PackSwitch {
  readonly options = input.required<readonly PackOption[]>();
  readonly selected = model.required<number>();
  protected readonly name = `pack-${String(nextId++)}`;
}
