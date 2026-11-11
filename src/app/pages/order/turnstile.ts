// Turnstile — только на /zakaz и только после показа страницы. Капча мягкая: не загрузилась или
// не прошла — заказ всё равно уходит, сервер ставит пометку (ADR 0004).
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

const load = (): Promise<TurnstileApi> => {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('turnstile missing'));
    };
    script.onerror = () => {
      loading = null;
      reject(new Error('turnstile blocked'));
    };
    document.head.append(script);
  });
  return loading;
};

export interface TurnstileHandle {
  /** Токен одноразовый: после отправки — новый. */
  reset(): void;
  destroy(): void;
}

export const mountTurnstile = (
  element: HTMLElement,
  siteKey: string,
  onToken: (token: string | null) => void,
): TurnstileHandle => {
  let api: TurnstileApi | null = null;
  let id: string | null = null;
  let destroyed = false;
  load()
    .then((loaded) => {
      if (destroyed) return;
      api = loaded;
      id = loaded.render(element, {
        sitekey: siteKey,
        appearance: 'interaction-only', // виден, только если нужен клик
        language: 'ru',
        callback: (token: string) => {
          onToken(token);
        },
        'expired-callback': () => {
          onToken(null);
        },
        'error-callback': () => {
          onToken(null);
        },
      });
    })
    .catch(() => {
      onToken(null);
    });
  return {
    reset: () => {
      onToken(null);
      if (api && id !== null) api.reset(id);
    },
    destroy: () => {
      destroyed = true;
      if (api && id !== null) api.remove(id);
    },
  };
};
