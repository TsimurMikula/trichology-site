import { Component } from '@angular/core';

@Component({
  selector: 'app-not-found',
  template:
    '<main class="narrow"><h1>Страница не найдена</h1><p><a href="/podbor">Подобрать средство</a> · <a href="/tovary">Все товары и цены</a> · <a href="/">На главную</a></p></main>',
})
export class NotFound {}
