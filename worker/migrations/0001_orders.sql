-- Заказы (server.md §6). Номер заказа = id + 1000 (первый — 1001).
-- Суммы — копейки. Время — ISO 8601 UTC. Позиции и источник — JSON.
CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_order_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'confirmed', 'sent', 'redeemed', 'refused', 'cancelled')),
  confirmed_at TEXT,
  sent_at TEXT,
  redeemed_at TEXT,
  refused_at TEXT,
  cancelled_at TEXT,
  payment TEXT NOT NULL DEFAULT 'cod',
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_index TEXT,
  lines TEXT NOT NULL,
  goods INTEGER NOT NULL,
  discount INTEGER NOT NULL,
  delivery INTEGER NOT NULL,
  total INTEGER NOT NULL,
  promo_code TEXT,
  promo_status TEXT,
  remind_refill INTEGER NOT NULL,
  remind_at TEXT,
  attribution TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  captcha_ok INTEGER NOT NULL
);

CREATE INDEX orders_ip_created ON orders (ip_hash, created_at);
CREATE INDEX orders_phone_status ON orders (phone, status);
