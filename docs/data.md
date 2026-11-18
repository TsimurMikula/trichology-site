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
  "type": "lotion",                  // lotion | serum | ampoules | shampoo | mask | spray | gel | cream | device | minoxidil | roller
  "name": "Лосьон против выпадения, 100 мл",
  "brand": "…",
  "tag": "Лосьон · 100 мл",          // одна метка «тип · объём» в сетке (N59); меток «выгоднее» нет — экономия считается (N60)
  "purpose": "Когда волосы сыплются сильнее обычного",
  "visible": true, "inStock": true,
  "onOrder": true,                   // берём у поставщика (N94); с N107 нигде не показываем и на срок не влияет — только учёт
  "volume": { "group": "dsd-3-1-shampoo", "label": "200 мл" }, // объёмы одного средства — свои товары, «Объём: …» в карточке, в сетке один (N100)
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
  "pregnancySafe": false,            // по инструкции можно при беременности и ГВ: метка + только такие при этих ответах (N58)
  "together": ["shampoo-x-oily"],    // «Применяют вместе» галочками: в итоге подбора и в блоке покупки карточки (1 шт., N101), галочка снята
  "courseNote": "…",                 // особенность курса под общим графиком (card.json → course)
  "reviews": [],                     // отзывы на карточке — от трёх настоящих, иначе блока нет
  "images": [{ "src": "lotion-x", "alt": "…" }]           // размеры и форматы готовит scripts/images.ts
}
```
**product-texts/<id товара>.json** — тексты карточки, по файлу на товар (ADR 0009): в общий список товаров (JS сетки, подбора, заказа) не попадают, карточка получает их в своём HTML.
```jsonc
{
  "seo": { "title": "…", "description": "…" },          // и описание в JSON-LD Product карточки
  "sections": [{ "id": "forWhom", "title": "Кому подходит", "text": "…" }],   // секции карточки; итог подбора показывает card.json → quizSections
  "faq": [{ "q": "…", "a": "…" }]
}
```
Новый товар — запись в `products.json` и файл текстов; переименовали `id` — переименовать и файл (`validateContent` назовёт забытый или лишний).
Миноксидил: `"excludeIf": { "pol": ["zhen"], "beremennost": ["da"] }`.

**card.json** — общее для всех карточек (грузят только карточка и блок курса): `together` — заголовок блока «Применяют вместе» (товары из `together`) и подсказка «Лучше вместе с лосьоном» для типов `hint.types` (шампунь, маска, N98); `trust` — 3 строки доверия у «Заказать» (их же показывает итог подбора); `course` — один график курса для главной, карточки и витрин (тексты не спорят); `quizSections` — какие `sections` товара итог подбора показывает до покупки («Кому подходит», «Как применять»).

**collections.json** (шаблон один для всех): `[{ "path": "/protiv-vypadeniya/syvorotki", "parent": "/protiv-vypadeniya", "filter": { "section": ["vypadenie"], "type": ["serum", "ampoules"], "brand": ["DSD de Luxe"] }, "h1": "…", "short": "Ампулы и сыворотки", "intro": "…", "text": "…", "faq": [...], "seo": {...} }]` — условия `section`, `type`, `brand` (как `products.json → brand`) складываются через «и»; `short` — название в чипах и заголовках групп каталога (нет — `h1`).

**Каталог `/tovary` (`site.json → catalog`, N101):** `groups` — адреса подборок по порядку, товары идут группами (товар — в первой подходящей, не попавшие — «Другое» в конце, `catalogGroups`); `links` — ссылки на подборки и бренды под товарами `[{ "title": "Бренды", "paths": [...] }]`, пустые подборки не показываются. **Фильтры** (N105, ADR 0010) — `content/facets.json`: `[{ "key": "tip", "title": "Тип", "options": [{ "id": "losony", "title": "Лосьоны и спреи", "filter": { "type": ["lotion", "spray"] } }] }]`; условие — как у подборки, плюс `concern` (задачи товара `products.json → concerns`, только по «Кому подходит» производителя). Ключ фильтра — параметр адреса, id варианта — значение (`?tip=losony,shampuni`). `validateContent`: ключи и варианты без повторов, у варианта есть товар, задача товара есть в вариантах. Все адреса проверяет `validateContent`. Индексируется, только если ≥ 2 видимых товаров и есть `text`; иначе страница есть, но `noindex` (и «Сейчас нет» + соседние подборки, если товаров 0).

**Страницы из блоков — `home.json`, `landings.json`, `pages.json` (ADR 0006):** у `landings.json` и `pages.json` схема одна — `{ "path", "h1"?, "seo", "noindex"?, "blocks" }`; главная — `{ seo, blocks }`. У любого блока необязательные `tone` (`soft` / `dark`) и `anchor` (якорь, уникален на странице); у `links` — `layout` (`list` / `tiles`); блок `contacts` без полей берёт контакты из `site.json`; `products` — всегда карточками «Подробнее» (N60); `hero` — блок покупки с выбором фасовки (`?kol=`). Пример: `{ "path": "/boroda", "seo": {...}, "blocks": [{ "type": "hero", "headline": "…", "productId": "kirkland-5" }, { "type": "products", "productIds": ["serum-x-10"] }, { "type": "timeline", "productId": "kirkland-5" }, { "type": "faq", "items": [...] }] }`. `timeline` без `items` берёт общий график `card.json → course`; `productId` — подпись `courseNote` товара под ним. Виды блоков — в §8в. Неизвестный вид или неверные данные блока роняют сборку.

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
    { "id": "beremennost", "when": { "beremennost": ["da"] }, "result": { "kind": "advice", "title": "…", "text": "…", "productIds": ["serum-x-10"] } },
    { "id": "rost-muzh", "when": { "cel": ["rost", "neznayu"], "pol": ["muzh"], "gde": ["makushka", "viski"], "kak": ["polgoda", "gody"] },
      "result": { "kind": "product", "productIds": ["kirkland-5"], "pack": 3, "note": "…", "reasons": ["…"] } },
    { "id": "default", "when": {}, "result": { "kind": "product", "productIds": ["lotion-x-100", "serum-x-10"], "reasons": ["…"] } }
  ],
  "addons": [{ "when": { "kozha": ["zhirnaya"] }, "productId": "shampoo-x-oily", "checked": true }],
  "pregnancyIf": { "beremennost": ["da"] },  // при этих ответах — только товары с pregnancySafe
  "adviceNote": "…",                   // над товарами совета: «решение о применении принимаете вы» (N51)
  "disclaimer": "…",                   // «это не диагноз»
  "fallback": { "title": "…", "text": "…" }   // ни одно правило не дало товар
}
```
Ответ — один вариант на вопрос (вопросов с несколькими ответами нет, N44). id вопросов и вариантов — `[a-z0-9]` (в `?o=cel-rost_pol-muzh` заняты «-», «_»). `when`: все вопросы совпадают, внутри — любой из вариантов; неотвеченный вопрос не совпадает. `productIds` — первый видимый, в наличии и не запрещённый `excludeIf`; нет такого → следующее правило. Совет (`advice`) — честный текст + товары (`productIds`, N51) с оговоркой `adviceNote`; при ответах `pregnancyIf` — только товары с `pregnancySafe`, нет таких — ссылка на каталог. Вопрос о беременности задаётся, только если такой товар есть в наличии (`quizForCatalog`). «Применяют вместе» — добавки по ответам (`addons`, отмечены) + `together` товара (галочка снята), с тем же фильтром. Под каждый видимый вариант вопроса 1 сборка делает готовую страницу `/podbor/<ответ>` (`entryAnswers`, N62). Подбор заканчивается, как только итог-совет уже точно известен. Товары в правилах до К4 — фокус (N94): Три-Энерджи 5,5 %, DSD 3.4, DNA+Peptide; Kirkland — заглушка миноксидила до поставщика.

**Остальное:** `promos.json` — `[{ code, partner, discount: { type: percent | fixed | none, value }, minTotal, active }]` (коды открыты в коде сайта — для партнёрских это нормально). `delivery.json` — `{ carrier, price, freeFrom, nudgeWithin, handlingDays, daysMin, daysMax, returns: { days } }` («до бесплатной ещё N BYN» — только когда до порога ≤ `nudgeWithin` BYN, N61). `messages.json` — шаблоны: сообщение другу, подтверждение покупателю (N34), «Сохранить подбор в Telegram». `features.json` — `{ promo, remindRefill, boroda, saveQuizToTelegram }` (+ `reviews`, `officePicker` — в своих задачах). `analytics.json` — `{ metrika, meta, tiktok: { enabled, id } }`. `site.json` — бренд, домен (для абсолютных `canonical`), `contacts` (Telegram, Viber, телефон, часы, реквизиты ИП), разделы, строка оплаты, каталог, `pregnancySafeLabel` (метка «Можно при беременности и ГВ»), `quizHint` (плитка и строка «Не знаете, с чего начать? Подбор за 1 минуту»), ключ Turnstile, `nav` — меню `{ header: [{title, path}], footer: [{title, links: [...]}] }` (путь можно с якорем `/#kak-zakazat`; сборка проверяет страницы, якоря и служебные страницы в подвале; подборка без товаров в наличии из подвала пропадает сама, N61); после запуска — `minReviewsForRating`. `reviews.json` (после запуска) — `{ productId, name, age, rating, weeks, text, photo, verified, date }`; рейтинг показываем с 5 живых отзывов (D51).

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
**Добавить товар в заказ:** в каталоге и подборках «В заказ» нет — только «Подробнее» (N57); «Добавить ещё товар» на заказе ведёт в каталог (с витрины — обратно на витрину, N61). В строке заказа — переключатель фасовки и «Убрать».
