import { Component } from '@angular/core';

/** 404: не тупик — сразу в подбор или к товарам (ссылки работают и без скриптов). */
@Component({
  selector: 'app-not-found',
  template: `<main class="narrow not-found">
    <h1>Страница не найдена</h1>
    <p class="lead">Возможно, ссылка устарела. Подберите средство или посмотрите все товары.</p>
    <div class="actions">
      <a class="button" href="/podbor">Подобрать средство</a>
      <a class="button outline" href="/tovary">Все товары и цены</a>
    </div>
    <p><a href="/">На главную</a></p>
  </main>`,
})
export class NotFound {}
