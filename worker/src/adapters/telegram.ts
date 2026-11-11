// Уведомления в чат Telegram через Bot API.
import type { Messages } from '../../../domain/schema';
import { orderMessage } from '../message';
import type { Notifier, PlacedOrder } from '../ports';

const TIMEOUT_MS = 5000;

export class TelegramNotifier implements Notifier {
  constructor(
    private readonly token: string,
    private readonly chatId: string,
    private readonly ctx: { shop: string; messages: Messages },
  ) {}

  async orderPlaced(order: PlacedOrder): Promise<void> {
    const { text, buttons } = orderMessage(order, this.ctx);
    await this.send({ text, reply_markup: { inline_keyboard: [buttons] } });
  }

  async alert(text: string): Promise<void> {
    await this.send({
      text: text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
    });
  }

  private async send(message: Record<string, unknown>): Promise<void> {
    const body = JSON.stringify({
      chat_id: this.chatId,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...message,
    });
    // Одна повторная попытка: сеть до Telegram иногда моргает, а заказ дороже лишней секунды.
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) return;
        // Ответ Telegram без токена: в журнал попадёт только код
        throw new Error(`telegram ${String(response.status)}`);
      } catch (error) {
        if (attempt >= 2) throw error;
      }
    }
  }
}
