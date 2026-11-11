// Проверка капчи Cloudflare Turnstile. Капча мягкая: «не прошла» не блокирует заказ (ADR 0004).
import type { Captcha } from '../ports';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export class TurnstileCaptcha implements Captcha {
  constructor(private readonly secret: string) {}

  async verify(token: string, ip: string | null): Promise<boolean> {
    const form = new FormData();
    form.append('secret', this.secret);
    form.append('response', token);
    if (ip !== null) form.append('remoteip', ip);
    const response = await fetch(VERIFY_URL, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return false;
    const result: { success?: boolean } = await response.json();
    return result.success === true;
  }
}
