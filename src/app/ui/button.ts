import { Component, input, output } from '@angular/core';

/** Главная кнопка: одна на экран, во всю ширину, ≥ 52 px. `outline` — второстепенная. */
@Component({
  selector: 'app-button',
  template: `<button
    type="button"
    class="button"
    [class.outline]="variant() === 'outline'"
    (click)="pressed.emit()"
  >
    <ng-content />
  </button>`,
  styleUrl: './button.css',
})
export class Button {
  readonly variant = input<'primary' | 'outline'>('primary');
  readonly pressed = output();
}
