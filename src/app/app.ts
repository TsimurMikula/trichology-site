import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Content } from './core/content';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `<header class="top">
      <a class="logo" routerLink="/">{{ name }}</a>
      <a class="catalog" routerLink="/tovary">Товары</a>
    </header>
    <router-outlet />`,
  styleUrl: './app.css',
})
export class App {
  protected readonly name = inject(Content).site.name;
}
