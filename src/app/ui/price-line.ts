import { Component, input } from '@angular/core';

/** Цена и «≈ N BYN в день». Высота строки постоянна, поэтому смена фасовки не двигает страницу. */
@Component({
  selector: 'app-price-line',
  template: `<b class="price">{{ price() }}</b>
    @if (perDay(); as text) {
      <span class="per-day">{{ text }}</span>
    }`,
  styleUrl: './price-line.css',
})
export class PriceLine {
  readonly price = input.required<string>();
  /** null — нет данных с упаковки, строку «в день» не показываем. */
  readonly perDay = input<string | null>(null);
}
