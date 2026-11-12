import { Component, inject, input } from '@angular/core';
import type { BlockOf } from '../../../../domain/schema';
import { Content } from '../../core/content';

/** Контакты магазина из site.json → contacts: показываем только заполненное. */
@Component({
  selector: 'app-contacts-block',
  template: `@if (block().title; as title) {
      <h2 class="block-title">{{ title }}</h2>
    }
    <p>
      Вопрос по заказу или доставке — Telegram:
      <a [href]="telegramUrl">&#64;{{ contacts.telegram }}</a>
    </p>
    @if (viberUrl; as viber) {
      <p>
        Viber: <a [href]="viber">{{ contacts.viber }}</a>
      </p>
    }
    @if (contacts.phone; as phone) {
      <p>
        Телефон: <a [href]="'tel:' + phone">{{ phone }}</a>
      </p>
    }
    @if (contacts.hours; as hours) {
      <p>Часы работы: {{ hours }}</p>
    }
    @if (contacts.requisites; as requisites) {
      <p class="requisites">{{ requisites }}</p>
    }`,
  styleUrl: './blocks.css',
})
export class ContactsBlock {
  readonly block = input.required<BlockOf<'contacts'>>();

  private readonly content = inject(Content);
  protected readonly contacts = this.content.site.contacts;
  protected readonly telegramUrl = this.content.telegramUrl;
  protected readonly viberUrl = this.content.viberUrl;
}
