import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { absoluteUrl } from '../../../domain/jsonld';
import { Content } from './content';

export interface PageMeta {
  title: string;
  description: string;
  /** Путь страницы без параметров: «/tovar/x». Из него строится абсолютный canonical. */
  path: string;
  /** Путь картинки для Open Graph. */
  image?: string;
  noindex?: boolean;
  jsonLd?: readonly object[];
}

/** Title, description, canonical, Open Graph, robots и JSON-LD страницы. */
@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly site = inject(Content).site;

  set(page: PageMeta): void {
    const url = absoluteUrl(this.site, page.path);
    this.title.setTitle(page.title);
    this.name('description', page.description);
    this.property('og:type', 'website');
    this.property('og:site_name', this.site.name);
    this.property('og:locale', 'ru_BY');
    this.property('og:title', page.title);
    this.property('og:description', page.description);
    this.property('og:url', url);
    if (page.image) this.property('og:image', absoluteUrl(this.site, page.image));
    else this.meta.removeTag(`property='og:image'`);
    this.robots(page.noindex === true);
    this.canonical(url);
    this.jsonLd(page.jsonLd ?? []);
  }

  /** Закрыть страницу от поиска или открыть: адрес с фильтрами меняется без смены страницы (N127). */
  robots(noindex: boolean): void {
    if (noindex) this.name('robots', 'noindex, follow');
    else this.meta.removeTag(`name='robots'`);
  }

  private name(name: string, content: string): void {
    this.meta.updateTag({ name, content });
  }

  private property(property: string, content: string): void {
    this.meta.updateTag({ property, content });
  }

  private canonical(url: string): void {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'canonical';
      this.document.head.appendChild(link);
    }
    link.href = url;
  }

  private jsonLd(items: readonly object[]): void {
    for (const old of this.document.head.querySelectorAll('script[data-jsonld]')) old.remove();
    for (const item of items) {
      const script = this.document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-jsonld', '');
      script.textContent = JSON.stringify(item);
      this.document.head.appendChild(script);
    }
  }
}
