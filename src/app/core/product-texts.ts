import { inject, Injectable, makeStateKey, TransferState } from '@angular/core';
import type { ProductTexts } from '../../../domain/schema';

/**
 * Тексты карточки (`content/product-texts/<id>.json`, ADR 0009): у каждого товара свой маленький кусок JS,
 * в общий список товаров (сетка, подбор, заказ) они не попадают.
 * Пререндер кладёт тексты страницы в её HTML (TransferState) — при первом показе браузер берёт их оттуда,
 * без лишнего запроса до гидратации; при переходе внутри сайта — подгружает кусок товара.
 */
@Injectable({ providedIn: 'root' })
export class ProductTextsLoader {
  private readonly state = inject(TransferState);

  async load(id: string): Promise<ProductTexts> {
    const key = makeStateKey<ProductTexts>(`texts-${id}`);
    const ready = this.state.get(key, null);
    if (ready) return ready;
    const file = (await import(`../../../content/product-texts/${id}.json`)) as {
      default: ProductTexts;
    };
    this.state.set(key, file.default);
    return file.default;
  }
}
