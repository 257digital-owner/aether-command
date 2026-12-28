// Serves the built Aether Command client and forwards online rooms to the room server.
// ROOM_ORIGIN overrides the default Render room server address.
const DEFAULT_ROOM_ORIGIN = 'https://aether-command-rooms.onrender.com';

function roomOrigin(env) {
  const raw = (env && env.ROOM_ORIGIN) || DEFAULT_ROOM_ORIGIN;
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:') return url.origin;
    // Local testing only.
    if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return url.origin;
  } catch { /* ignore */ }
  return null;
}

function json(value) {
  return Response.json(value, { headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = roomOrigin(env);
    if (url.pathname === '/api/online') {
      if (!origin) return json({ online: false });
      // Wake the free room server; a cold start takes about a minute.
      ctx.waitUntil(fetch(origin + '/api/online').catch(() => {}));
      try {
        const res = await fetch(origin + '/api/online', { signal: AbortSignal.timeout(4000) });
        res.body?.cancel?.();
        return json({ online: res.ok });
      } catch {
        // No quick answer: the free server is probably waking up.
        return json({ online: true });
      }
    }
    if (url.pathname === '/ws') {
      if (!origin) return new Response('Online 1v1 is not available on this site.', { status: 404 });
      const target = new URL(url.pathname + url.search, origin);
      return fetch(new Request(target, request));
    }
    return env.ASSETS.fetch(request);
  },
};
