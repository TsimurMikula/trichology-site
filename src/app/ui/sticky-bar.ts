import { Component, input } from '@angular/core';

/** Липкая нижняя панель на телефоне: сумма слева, главная кнопка справа (передаётся содержимым). */
@Component({
  selector: 'app-sticky-bar',
  template: `<div class="bar">
    <div class="sum">
      {{ label() }}
      <b>{{ value() }}</b>
    </div>
    <div class="action"><ng-content /></div>
  </div>`,
  styleUrl: './sticky-bar.css',
})
export class StickyBar {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
}
