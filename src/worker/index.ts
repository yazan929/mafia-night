// Worker entry: creates rooms, routes each room's WebSocket to its Durable Object, and serves
// the shared templates library. Everything else (the website itself) is served as static assets.
export { Room } from './room';
export { Templates } from './templates';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I / O to avoid confusion with 1 / 0
const MAX_TEMPLATE_BODY = 10 * 1024;

function randomCode(): string {
  const b = crypto.getRandomValues(new Uint8Array(4));
  return [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (status: number, error: string, headers: HeadersInit = {}) => json({ error }, status, headers);

/** The request body as text, or null if it's larger than `max` bytes. */
async function readBody(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get('content-length')) > max) return null;
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

async function templatesApi(req: Request, env: Env, path: string): Promise<Response | null> {
  const lib = () => env.TEMPLATES.get(env.TEMPLATES.idFromName('global'));

  if (path === '/api/templates') {
    if (req.method === 'GET') return json(await lib().list());
    if (req.method === 'POST') {
      const text = await readBody(req, MAX_TEMPLATE_BODY);
      if (text === null) return fail(413, 'Request body is too large (10 KB at most).');
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        return fail(400, 'The body must be JSON: { name, settings }.');
      }
      if (typeof body !== 'object' || body === null || Array.isArray(body))
        return fail(400, 'The body must be JSON: { name, settings }.');
      const { name, settings } = body as { name?: unknown; settings?: unknown };
      const res = await lib().save(name, settings);
      return res.ok ? json(res.template, res.created ? 201 : 200) : fail(res.status, res.error);
    }
    return fail(405, 'Method not allowed.', { allow: 'GET, POST' });
  }

  const m = path.match(/^\/api\/templates\/([^/]+)$/);
  if (m) {
    if (req.method !== 'DELETE') return fail(405, 'Method not allowed.', { allow: 'DELETE' });
    const id = m[1]!; // ids are UUIDs, so there's nothing to decode
    if (!/^[\w-]{1,64}$/.test(id) || !(await lib().remove(id))) return fail(404, 'No template with that id.');
    return json({ ok: true });
  }
  return null;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname === '/api/create' && req.method === 'POST') {
      for (let i = 0; i < 25; i++) {
        const code = randomCode();
        const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
        if (await stub.init(code)) return Response.json({ code });
      }
      return Response.json({ error: 'No free room codes, try again.' }, { status: 503 });
    }

    const m = url.pathname.match(/^\/api\/room\/([A-Za-z]{4})\/ws$/);
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      const code = m[1]!.toUpperCase();
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }

    if (url.pathname.startsWith('/api/templates')) {
      try {
        const res = await templatesApi(req, env, url.pathname);
        if (res) return res;
      } catch (e) {
        console.error('templates API', e);
        return fail(500, 'Something went wrong. Try again.');
      }
    }

    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
