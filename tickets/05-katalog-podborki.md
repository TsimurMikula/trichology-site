# 05: Каталог и подборки

**Что сделать:** `/tovary` (все товары, фильтры — ссылки на подборки) и подборки из `collections.json` по одному шаблону (H1, вступление, товары, текст, FAQ, соседние подборки); хлебные крошки; `sitemap.xml`, `robots.txt` с `Clean-param`; `check-dist`.
**Заблокирована:** 03.
**Статус:** ✅ готова 12.11.2026 (`handoff/HANDOFF-10.md`)
**Модель / effort:** Sonnet 5.5 / medium; в конце `simplify`.
**Читать:** `site/ARCHITECTURE.md`; `site/docs/data.md` §4 (подборки); `site/docs/analytics-seo.md` §8.
**Швы для тестов (TDD):** `collectionView` (отбор по условию; ≥ 2 товаров и текст → индекс; меньше → `noindex`; 0 → «Сейчас нет» + соседние); `check-dist` (все страницы собраны; у каждой `title`, `canonical`, OG, JSON-LD; видимые без входящих ссылок; список подборок без текста).

## Готово, когда
- [x] Подборки из примера собираются (`content/collections.json`); пустая подборка не даёт 404 (e2e).
- [x] `sitemap.xml` содержит только индексируемые страницы; `robots.txt` с `Clean-param`.
- [x] `check-dist` в CI (входит в `npm run build`).
- [x] Коммит, push, запись в `handoff/`.
