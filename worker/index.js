// Serves the built Aether Command client (dist/) as static assets.
// Online 1v1 needs the room server, which does not run on this static site.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/online') {
      return Response.json({ online: false });
    }
    if (url.pathname === '/ws') {
      return new Response('Online 1v1 is not available on this site.', { status: 404 });
    }
    return env.ASSETS.fetch(request);
  },
};
