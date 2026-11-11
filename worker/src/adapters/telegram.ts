// Уведомления в чат Telegram через Bot API.
import type { Messages } from '../../../domain/schema';
import { esc, orderMessage } from '../message';
import type { Notifier, PlacedOrder } from '../ports';

const TIMEOUT_MS = 4000;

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
    await this.send({ text: esc(text) });
  }

  private async send(message: Record<string, unknown>): Promise<void> {
    const body = JSON.stringify({
      chat_id: this.chatId,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...message,
    });
    // Одна повторная попытка — только когда сообщение точно не ушло (сеть, 429, 5xx).
    // После таймаута не повторяем: Telegram мог уже доставить, другу пришёл бы дубль.
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        if (attempt >= 2 || (error instanceof Error && error.name === 'TimeoutError')) throw error;
        continue;
      }
      if (response.ok) return;
      // В ошибке — только код ответа, без токена и текста заказа
      const retryable = response.status === 429 || response.status >= 500;
      if (attempt >= 2 || !retryable) throw new Error(`telegram ${String(response.status)}`);
    }
  }
}
