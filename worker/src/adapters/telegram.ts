// Уведомления в чат Telegram через Bot API.
import type { Messages } from '../../../domain/schema';
import { esc, orderMessage } from '../message';
import type { Notifier, PlacedOrder, StatusEdit } from '../ports';
import { statusButtons, withStatus } from '../status';

const TIMEOUT_MS = 4000;
const MAX_WAIT_MS = 3000;

/** Сколько ждать после 429: Telegram пишет `parameters.retry_after` в секундах. */
const retryAfterMs = async (response: Response): Promise<number> => {
  try {
    const body = await response.json<{ parameters?: { retry_after?: unknown } }>();
    const seconds = body.parameters?.retry_after;
    return typeof seconds === 'number' && seconds > 0 ? seconds * 1000 : 1000;
  } catch {
    return 1000;
  }
};

export class TelegramNotifier implements Notifier {
  constructor(
    private readonly token: string,
    private readonly chatId: string,
    private readonly ctx: { shop: string; messages: Messages },
  ) {}

  async orderPlaced(order: PlacedOrder): Promise<void> {
    const { text, buttons } = orderMessage(order, this.ctx);
    // Кнопки статусов — только у сохранённого заказа: у «T…» в базе нет строки.
    const rows = order.stored ? [buttons, statusButtons(order.number)] : [buttons];
    await this.call('sendMessage', {
      ...this.base(),
      text,
      reply_markup: { inline_keyboard: rows },
    });
  }

  async alert(text: string): Promise<void> {
    await this.call('sendMessage', { ...this.base(), text: esc(text) });
  }

  async statusChanged(edit: StatusEdit): Promise<void> {
    const { text, entities } = withStatus(edit.text, edit.entities, edit.statusLine);
    // Текст и разметку возвращаем как были (entities вместо parse_mode) плюс строка статуса.
    await this.call('editMessageText', {
      chat_id: edit.chatId,
      message_id: edit.messageId,
      text,
      entities,
      link_preview_options: { is_disabled: true },
      reply_markup: edit.replyMarkup,
    });
  }

  async answerCallback(callbackId: string, text: string): Promise<void> {
    await this.call('answerCallbackQuery', { callback_query_id: callbackId, text });
  }

  private base(): Record<string, unknown> {
    return {
      chat_id: this.chatId,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    };
  }

  private async call(method: string, payload: Record<string, unknown>): Promise<void> {
    const body = JSON.stringify(payload);
    // Одна повторная попытка — только когда сообщение точно не ушло (сеть, 429, 5xx).
    // После таймаута не повторяем: Telegram мог уже доставить, другу пришёл бы дубль.
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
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
      const wait = response.status === 429 ? await retryAfterMs(response) : 0;
      const retryable = (response.status === 429 && wait <= MAX_WAIT_MS) || response.status >= 500;
      if (attempt >= 2 || !retryable) throw new Error(`telegram ${String(response.status)}`);
      // 429: ждём, сколько просит Telegram; дольше MAX_WAIT_MS — дошлёт расписание (resend.ts)
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}
