// The roar cloud: a tiny Cloudflare Worker + R2 bucket so a roar recorded on
// any phone lands in the family library everywhere. Uploads need the family
// key; listening is public (the URLs are unguessable enough for a toddler's
// roar collection, and nothing personal is stored - just roars).

const FAMILY = 'harding';
const ALLOWED_ORIGINS = [
  'https://theabcbear.com',
  'https://www.theabcbear.com',
  'https://chriskharding.github.io',
  'http://localhost:5180',
  'http://localhost:5178',
];

const cors = (origin) => ({
  'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-bear-key',
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin') ?? '';
    const headers = cors(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers });
    }

    // GET /roars -> ["sfx:roar:extra:7", ...]
    if (request.method === 'GET' && url.pathname === '/roars') {
      const list = await env.ROARS.list({ prefix: `${FAMILY}/` });
      const ids = list.keys.map((k) => k.name.slice(FAMILY.length + 1));
      return Response.json(ids, { headers });
    }

    // GET /roar/<id> -> the audio
    if (request.method === 'GET' && url.pathname.startsWith('/roar/')) {
      const id = decodeURIComponent(url.pathname.slice('/roar/'.length));
      const { value, metadata } = await env.ROARS.getWithMetadata(
        `${FAMILY}/${id}`,
        { type: 'arrayBuffer' },
      );
      if (!value) return new Response('not found', { status: 404, headers });
      return new Response(value, {
        headers: {
          ...headers,
          'content-type': metadata?.type ?? 'audio/wav',
          'cache-control': 'public, max-age=300',
        },
      });
    }

    // PUT /roar/<id> (audio body, x-bear-key header) -> stored
    if (request.method === 'PUT' && url.pathname.startsWith('/roar/')) {
      if (request.headers.get('x-bear-key') !== env.BEAR_KEY) {
        return new Response('nope', { status: 403, headers });
      }
      const id = decodeURIComponent(url.pathname.slice('/roar/'.length));
      if (!/^sfx:roar:[a-z0-9:_-]+$/i.test(id)) {
        return new Response('bad id', { status: 400, headers });
      }
      const body = await request.arrayBuffer();
      if (body.byteLength > 2_000_000) {
        return new Response('too big', { status: 413, headers });
      }
      await env.ROARS.put(`${FAMILY}/${id}`, body, {
        metadata: { type: request.headers.get('content-type') ?? 'audio/wav' },
      });
      return Response.json({ ok: true }, { headers });
    }

    // Family progress sync. The code IS the login: knowing it is access.
    // GET /state/<code> -> the family's saved state (404 if none yet)
    // PUT /state/<code> (JSON <= 128KB) -> stored
    if (url.pathname.startsWith('/state/')) {
      const code = decodeURIComponent(url.pathname.slice('/state/'.length)).toLowerCase();
      if (!/^[a-z0-9-]{4,32}$/.test(code)) {
        return new Response('bad code', { status: 400, headers });
      }
      const kvKey = `state/${code}`;
      if (request.method === 'GET') {
        const value = await env.ROARS.get(kvKey, 'text');
        if (!value) return new Response('not found', { status: 404, headers });
        return new Response(value, {
          headers: { ...headers, 'content-type': 'application/json' },
        });
      }
      if (request.method === 'PUT') {
        const body = await request.text();
        if (body.length > 128_000) return new Response('too big', { status: 413, headers });
        try { JSON.parse(body); } catch { return new Response('bad json', { status: 400, headers }); }
        await env.ROARS.put(kvKey, body);
        return Response.json({ ok: true }, { headers });
      }
    }

    return new Response('abc bear roar cloud 🐻', { headers });
  },
};
