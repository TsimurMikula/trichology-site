import { Component, inject } from '@angular/core';
import { Content } from '../../core/content';

@Component({
  selector: 'app-home',
  template: '<main><h1>{{ name }}</h1><p>Сайт скоро откроется.</p></main>',
})
export class Home {
  protected readonly name = inject(Content).site.name;
}
