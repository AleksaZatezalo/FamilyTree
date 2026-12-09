export interface RecordedCall {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
}

type Reply = Response | { status?: number; body?: unknown } | unknown;
type Handler = (call: RecordedCall, params: Record<string, string>) => Reply | Promise<Reply>;

export const created = (body: unknown) => ({ status: 201, body });
export const noContent = () => new Response(null, { status: 204 });
export const apiError = (
  status: number,
  code: string,
  message: string,
  details?: { path: string; message: string }[],
) => ({ status, body: { error: { code, message, ...(details ? { details } : {}) } } });

function toResponse(reply: Reply): Response {
  if (reply instanceof Response) return reply;
  if (typeof reply === 'object' && reply !== null && ('status' in reply || 'body' in reply)) {
    const { status = 200, body } = reply as { status?: number; body?: unknown };
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  return new Response(JSON.stringify(reply), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function compile(pattern: string) {
  const [method, path] = pattern.split(' ') as [string, string];
  const names: string[] = [];
  const source = path.replace(/:([A-Za-z]+)/g, (_match, name: string) => {
    names.push(name);
    return '([^/]+)';
  });
  return { method, regex: new RegExp(`^${source}$`), names };
}

/**
 * A fake `fetch` for the API. Handlers are keyed by "METHOD /path/:param"; unknown routes answer
 * with a 404 in the API's error format. Every call is recorded.
 */
export function createApiMock(handlers: Record<string, Handler | Reply>) {
  const routes = Object.entries(handlers).map(([pattern, handler]) => ({
    ...compile(pattern),
    handler,
  }));
  const calls: RecordedCall[] = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const call: RecordedCall = {
      method: (init?.method ?? 'GET').toUpperCase(),
      path: url.pathname.replace(/^\/api/, ''),
      query: url.searchParams,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);

    for (const route of routes) {
      const match = route.regex.exec(call.path);
      if (route.method !== call.method || !match) continue;
      const params = Object.fromEntries(
        route.names.map((name, index) => [name, decodeURIComponent(match[index + 1]!)]),
      );
      const reply =
        typeof route.handler === 'function'
          ? await (route.handler as Handler)(call, params)
          : route.handler;
      return toResponse(reply);
    }
    return toResponse(apiError(404, 'NOT_FOUND', 'Route not found'));
  });

  return {
    fetch: fetchMock,
    calls,
    install: () => vi.stubGlobal('fetch', fetchMock),
    callsTo: (method: string, path: RegExp | string) =>
      calls.filter(
        (call) =>
          call.method === method &&
          (typeof path === 'string' ? call.path === path : path.test(call.path)),
      ),
  };
}
