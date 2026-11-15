# Данные и параметры ссылок

Часть `site/ARCHITECTURE.md`. Схема каждого файла после его задачи живёт в `domain/schema.ts` — она главнее примеров ниже; здесь — правила и «почему».

## 4. Данные (`content/`)
Форма каждого файла — схема Valibot в `domain/schema.ts`. Цены в JSON — BYN, в `domain` — копейки. Числа из настроек в текстах — подстановками: `{delivery.price}`, `{delivery.daysMin}`, `{returns.days}`.

**products.json:**
```jsonc
{
  "id": "lotion-x-100",              // не меняется; на него ссылаются подбор, наборы, заказы
  "slug": "losyon-protiv-vypadeniya-x",
  "kind": "single",                  // single | bundle
  "section": "vypadenie",            // id из site.json → sections
  "type": "lotion",                  // lotion | serum | ampoules | shampoo | minoxidil | roller
  "name": "Лосьон против выпадения, 100 мл",
  "brand": "…",
  "purpose": "Когда волосы сыплются сильнее обычного",
  "visible": true, "inStock": true,
  "price": 95,                       // за 1 шт.
  "unitNames": ["флакон", "флакона", "флаконов"],
  "daysPerUnit": 28,                 // null → нет данных с упаковки (N24)
  "packs": [
    { "units": 1 },                  // без price → units × price
    { "units": 3, "price": 270, "default": true, "gift": "Мерная пипетка и памятка" },
    { "units": 6, "price": 510 }
  ],
  "components": [],                  // bundle: [{ "productId": "…", "units": 3 }]
  "similar": ["serum-x-12"],         // пусто → товары того же раздела
  "excludeIf": {},                   // ответы подбора, при которых товар нельзя
  "sections": [{ "id": "forWhom", "title": "Кому подходит", "text": "…" }],   // секции карточки
  "faq": [{ "q": "…", "a": "…" }],
  "images": [{ "src": "lotion-x", "alt": "…" }],          // размеры и форматы готовит scripts/images.ts
  "seo": { "title": "…", "description": "…" }
}
```
Миноксидил: `"excludeIf": { "pol": ["zhen"], "beremennost": ["da"] }`.

**collections.json** (шаблон один для всех): `[{ "path": "/protiv-vypadeniya/syvorotki", "parent": "/protiv-vypadeniya", "filter": { "section": ["vypadenie"], "type": ["serum", "ampoules"] }, "h1": "…", "intro": "…", "text": "…", "faq": [...], "seo": {...} }]`. Индексируется, только если ≥ 2 видимых товаров и есть `text`; иначе страница есть, но `noindex` (и «Сейчас нет» + соседние подборки, если товаров 0).

**Страницы из блоков — `home.json`, `landings.json`, `pages.json` (ADR 0006):** у `landings.json` и `pages.json` схема одна — `{ "path", "h1"?, "seo", "noindex"?, "blocks" }`; главная — `{ seo, blocks }`. У любого блока необязательные `tone` (`soft` / `dark`) и `anchor` (якорь, уникален на странице); у `links` — `layout` (`list` / `tiles`); блок `contacts` без полей берёт контакты из `site.json`; `products` — всегда карточками «Подробнее» (N60); `hero` — блок покупки с выбором фасовки (`?kol=`). Пример: `{ "path": "/boroda", "seo": {...}, "blocks": [{ "type": "hero", "headline": "…", "productId": "kirkland-5" }, { "type": "products", "productIds": ["serum-x-10"] }, { "type": "timeline", "items": [...] }, { "type": "faq", "items": [...] }] }`. Виды блоков — в §8в. Неизвестный вид или неверные данные блока роняют сборку.

**quiz.json** (схема — `quizSchema`, пример — сам `content/quiz.json`):
```jsonc
{
  "seo": { "title": "…", "description": "…" },
  "questions": [                       // первый вопрос — вход по ?cel=
    { "id": "cel", "text": "Чего хотите добиться?", "why": "…",
      "options": [{ "id": "rost", "label": "…", "hint": "…", "summary": "хотите отрастить волосы…" }, { "id": "boroda", "feature": "boroda", … }] },
    { "id": "pol", "showIf": { "cel": ["vypadenie", "rost", "gusche", "neznayu"] }, … },
    { "id": "beremennost", "showIf": { "pol": ["zhen"] }, … }
  ],
  "rules": [                           // сверху вниз, первое совпавшее побеждает
    { "id": "beremennost", "when": { "beremennost": ["da"] }, "result": { "kind": "advice", "title": "…", "text": "…" } },
    { "id": "rost-muzh", "when": { "cel": ["rost", "neznayu"], "pol": ["muzh"], "gde": ["makushka", "viski"], "kak": ["polgoda", "gody"] },
      "result": { "kind": "product", "productIds": ["kirkland-5"], "pack": 3, "note": "…", "reasons": ["…"] } },
    { "id": "default", "when": {}, "result": { "kind": "product", "productIds": ["lotion-x-100", "serum-x-10"], "reasons": ["…"] } }
  ],
  "addons": [{ "when": { "kozha": ["zhirnaya"] }, "productId": "shampoo-x-oily", "checked": true }],
  "fallback": { "title": "…", "text": "…" }   // ни одно правило не дало товар
}
```
Ответ — один вариант на вопрос (вопросов с несколькими ответами нет, N44). id вопросов и вариантов — `[a-z0-9]` (в `?o=cel-rost_pol-muzh` заняты «-», «_»). `when`: все вопросы совпадают, внутри — любой из вариантов; неотвеченный вопрос не совпадает. `productIds` — первый видимый, в наличии и не запрещённый `excludeIf`; нет такого → следующее правило. Совет (`advice`) — итог без товара: текст + кнопка «Написать консультанту». Подбор заканчивается, как только итог-совет уже точно известен. Товары в правилах — заглушки до прайса поставщика.

**Остальное:** `promos.json` — `[{ code, partner, discount: { type: percent | fixed | none, value }, minTotal, active }]` (коды открыты в коде сайта — для партнёрских это нормально). `delivery.json` — `{ carrier, price, freeFrom, handlingDays, daysMin, daysMax, returns: { days } }`. `messages.json` — шаблоны: сообщение другу, подтверждение покупателю (N34), «Сохранить подбор в Telegram». `features.json` — `{ promo, remindRefill, boroda, saveQuizToTelegram }` (+ `reviews`, `officePicker` — в своих задачах). `analytics.json` — `{ metrika, meta, tiktok: { enabled, id } }`. `site.json` — бренд, домен (для абсолютных `canonical`), `contacts` (Telegram, Viber, телефон, часы, реквизиты ИП), разделы, строка оплаты, каталог, ключ Turnstile, `nav` — меню `{ header: [{title, path}], footer: [{title, links: [...]}] }` (путь можно с якорем `/#kak-zakazat`; сборка проверяет страницы, якоря и служебные страницы в подвале); после запуска — `minReviewsForRating`. `reviews.json` (после запуска) — `{ productId, name, age, rating, weeks, text, photo, verified, date }`; рейтинг показываем с 5 живых отзывов (D51).

**`validateContent` (CI):** уникальные `id`, `slug`, пути (товары, подборки, посадочные не пересекаются); все ссылки существуют (подбор, наборы, похожие, блоки, добавки, `excludeIf`, `showIf`, разделы, `filter` подборок, `parent`); одна фасовка по умолчанию; **цена фасовки ≤ штуки × цена за штуку** (защита от устаревшей цены после смены прайса); последнее правило — `when: {}`; `showIf` — только на более ранний вопрос; `feature` варианта — флаг из `features.json`; `excludeIf` — существующие вопросы и варианты; нет стоп-слов D53 («гарантируем результат», «вылечит», «врач рекомендует»…); неизвестная подстановка `{…}`.

**Секреты** — переменные окружения Worker, свои в каждом окружении: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`, `TURNSTILE_SECRET`.

## 5. Параметры ссылок и источник
| Параметр | Что делает | Неверное значение |
|---|---|---|
| `kol` (`?kol=6`) | выбирает фасовку на этой странице | по умолчанию |
| `promo` (`?promo=anna10`) | подставляет код в заказ (верхний регистр) | на сайте — «промокод не найден», заказ уходит без скидки, код виден другу |
| `cel` (`/podbor?cel=rost`) | выбирает первый ответ подбора (чипы ведут на готовую страницу `/podbor/rost` — быстрее, N62; `?cel=` — для старых и рекламных ссылок) | подбор с начала |
| `utm_*`, `fbclid`, `ttclid`, `yclid` | источник заказа; метки — для передачи заказов в рекламу с сервера (позже) | — |
**Каждая ссылка для блогера, рекламы, Direct и описания профиля — с `utm_source` (и `promo` для блогера)**, например `/minoksidil?utm_source=instagram&utm_medium=blogger&utm_campaign=anna&promo=anna10`. Instagram в Direct не добавляет `fbclid`: без `utm_source` заказ запишется как «прямой заход» (A7, 12.11.2026). Ответы подбора `o` в Метрику и GA4 не уходят (`pageUrl`).
`kol` и `cel` действуют только на открытой странице. Источник хранится в браузере 30 дней, новый вход с `utm`, `promo` или меткой заменяет старый (последний переход); при заказе добавляются куки `_fbc`, `_fbp`, `_ttp`. **Хранилище браузера — только после показа страницы** и в try/catch (иначе ошибка гидратации и прыжок вёрстки; во встроенных браузерах оно может не работать). Блоки фасовок — одной высоты. Ключ черновика с версией; позиции с исчезнувшим товаром или фасовкой выбрасываются.
**Заказ из каталога:** «В заказ» кладёт 1 шт.; в строке заказа — переключатель «1 / 3 (курс 3 мес.) / 6» и «убрать».
