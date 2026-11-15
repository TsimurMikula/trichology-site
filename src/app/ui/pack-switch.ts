import { Component, input, model } from '@angular/core';
import type { PackChoice } from '../../../domain/pricing';

let nextId = 0;

/** Переключатель фасовки 1 / 3 / 6: настоящие radio, блоки одной высоты — вёрстка не прыгает. Подписи — `packChoices`. */
@Component({
  selector: 'app-pack-switch',
  templateUrl: './pack-switch.html',
})
export class PackSwitch {
  readonly options = input.required<readonly PackChoice[]>();
  readonly selected = model.required<number>();
  protected readonly name = `pack-${String(nextId++)}`;
}
