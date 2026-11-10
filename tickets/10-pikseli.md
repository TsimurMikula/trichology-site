# 10: Пиксели Meta и TikTok

**Что сделать:** Адаптеры Meta Pixel и TikTok Pixel в `track()`, включение флагом в `analytics.json`; тестовое событие с суммой в BYN (не принимает — сумма без валюты). Когда: перед стартом рекламы Meta (N20).
**Заблокирована:** 09.
**Статус:** заготовка — дописать шаги и критерии в начале своей сессии (после запуска)
**Модель / effort:** Sonnet 5.5 / medium.
**Читать:** `site/ARCHITECTURE.md`; `site/docs/analytics-seo.md` §7.
**Швы для тестов (TDD):** сопоставление событий для Meta и TikTok.

## Готово, когда
- [ ] События видны в Events Manager и TikTok Events.
- [ ] Коммит, push, запись в `handoff/`.
