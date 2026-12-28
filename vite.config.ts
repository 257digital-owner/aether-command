import { defineConfig, type Plugin } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
// @ts-expect-error plain ESM room server shared with server.mjs
import { attachGameServer } from './server/rooms.mjs';

/** Tells the client that the online room server is present. */
function onlineEndpoint(req: IncomingMessage, res: ServerResponse, next: () => void): void {
  if ((req.url || '').split('?')[0] !== '/api/online') { next(); return; }
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end('{"online":true}');
}

/** Adds the multiplayer WebSocket room server to Vite's dev and preview servers. */
function aetherMultiplayer(): Plugin {
  return {
    name: 'aether-multiplayer',
    configureServer(server) {
      if (server.httpServer) attachGameServer(server.httpServer as import('node:http').Server);
      server.middlewares.use(onlineEndpoint);
    },
    configurePreviewServer(server) {
      if (server.httpServer) attachGameServer(server.httpServer as import('node:http').Server);
      server.middlewares.use(onlineEndpoint);
    },
  };
}

export default defineConfig({
  plugins: [aetherMultiplayer()],
  server: { host: '0.0.0.0', port: 3000, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 3000, allowedHosts: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
