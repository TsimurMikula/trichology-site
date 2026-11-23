// Уведомления в чат Telegram через Bot API.
import type { Messages } from '../../../domain/schema';
import { esc, orderMessage, reviewMessage } from '../message';
import type { Notifier, PlacedOrder, ReceivedReview, StatusEdit } from '../ports';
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

  async reviewReceived(received: ReceivedReview): Promise<void> {
    await this.call('sendMessage', { ...this.base(), text: reviewMessage(received) });
    const { photos } = received;
    if (photos.length === 0) return;
    // Фото — отдельным сообщением: подпись к фото у Telegram до 1024 знаков, текст отзыва длиннее
    const form = new FormData();
    form.set('chat_id', this.chatId);
    const files = photos.map(
      (photo, i) => [`photo${String(i)}`, new Blob([photo.bytes], { type: photo.type })] as const,
    );
    const [single] = files;
    if (files.length === 1 && single) {
      form.set('photo', single[1], 'photo');
      form.set('caption', `Фото к отзыву: ${received.review.name}`);
      await this.call('sendPhoto', form);
      return;
    }
    form.set(
      'media',
      JSON.stringify(files.map(([name]) => ({ type: 'photo', media: `attach://${name}` }))),
    );
    for (const [name, blob] of files) form.set(name, blob, name);
    await this.call('sendMediaGroup', form);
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

  private async call(method: string, payload: Record<string, unknown> | FormData): Promise<void> {
    // Файлы — multipart: заголовок с границей браузерная часть Worker ставит сама
    const body = payload instanceof FormData ? payload : JSON.stringify(payload);
    const headers: Record<string, string> =
      payload instanceof FormData ? {} : { 'Content-Type': 'application/json' };
    // Одна повторная попытка — только когда сообщение точно не ушло (сеть, 429, 5xx).
    // После таймаута не повторяем: Telegram мог уже доставить, другу пришёл бы дубль.
    for (let attempt = 1; ; attempt++) {
      let response: Response;
      try {
        response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
          method: 'POST',
          headers,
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
