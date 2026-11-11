#!/usr/bin/env bash
# Включает кнопки статусов заказа в тестовом окружении (задача 07). Запускать из папки site/:
#   bash scripts/telegram-webhook.sh
# Нужно: вы вошли в Cloudflare (npx wrangler whoami), бот создан (задача 03), код с /api/telegram выложен (push в main → CI).
# Токен бота вводится скрыто и нигде не сохраняется; секрет вебхука создаётся здесь же.
set -euo pipefail

ENV_NAME="test"
SITE_URL="https://gustota-test.mikulatsimur.workers.dev"

echo "Шаг 1. Id пользователей Telegram, которым можно менять статусы (вы и друг)."
echo "  Каждый пишет боту @userinfobot в личку и присылает вам число из строки Id."
read -r -p "  Id через запятую (например 123456789,987654321): " USER_IDS
[[ "$USER_IDS" =~ ^[0-9]+(,[0-9]+)*$ ]] || { echo "Нужны только числа через запятую."; exit 1; }

echo "Шаг 2. Токен бота (из @BotFather; тот же, что в TELEGRAM_BOT_TOKEN). Ввод не виден."
read -r -s -p "  Токен: " BOT_TOKEN
echo
[ -n "$BOT_TOKEN" ] || { echo "Токен пустой."; exit 1; }

WEBHOOK_SECRET="$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")"

echo "Шаг 3. Записываю секреты в окружение $ENV_NAME."
printf '%s' "$WEBHOOK_SECRET" | npx wrangler secret put TELEGRAM_WEBHOOK_SECRET --env "$ENV_NAME"
printf '%s' "$USER_IDS" | npx wrangler secret put TELEGRAM_ALLOWED_USER_IDS --env "$ENV_NAME"

echo "Шаг 4. Подключаю вебхук: Telegram будет присылать нажатия кнопок на $SITE_URL/api/telegram."
RESPONSE="$(curl -sS "https://api.telegram.org/bot${BOT_TOKEN}/setWebhook" \
  --data-urlencode "url=${SITE_URL}/api/telegram" \
  --data-urlencode "secret_token=${WEBHOOK_SECRET}" \
  --data-urlencode 'allowed_updates=["callback_query"]' \
  --data-urlencode "drop_pending_updates=true")"
echo "  Ответ Telegram: $RESPONSE"
echo "$RESPONSE" | grep -q '"ok":true' || { echo "Вебхук не подключён."; exit 1; }

echo "Готово. Проверка: оформите тестовый заказ на $SITE_URL и нажмите «Подтверждён» под сообщением в тестовом чате."
