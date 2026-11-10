import { SECURITY_HEADERS } from './headers';

export interface Env {
  ASSETS: Fetcher;
  /** "1" — тестовое окружение: всем ответам добавляем noindex. */
  NOINDEX?: string;
}

function withHeaders(response: Response, env: Env): Response {
  const result = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) result.headers.set(name, value);
  if (env.NOINDEX === '1') result.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return result;
}

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/health') {
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  }
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return Response.json({ error: 'not_found' }, { status: 404 });
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return withHeaders(await route(request, env), env);
  },
} satisfies ExportedHandler<Env>;
