-- Заказ дошёл до чата друга (ADR 0004): пустое — не дошёл, расписание дошлёт (worker/src/resend.ts).
-- Кто привёл по промокоду — чтобы досланное сообщение было таким же, как обычное.
ALTER TABLE orders ADD COLUMN notified_at TEXT;
ALTER TABLE orders ADD COLUMN promo_partner TEXT;

-- Заказы до этой миграции не досылать.
UPDATE orders SET notified_at = created_at;

CREATE INDEX orders_unnotified ON orders (created_at) WHERE notified_at IS NULL;
