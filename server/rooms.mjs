// Room relay for Aether Command multiplayer.
// The server only creates rooms and relays messages between the host and the guest.
// The host runs the battle simulation; no game state is stored on the server.

import { WebSocketServer } from 'ws';

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const rooms = new Map();

function makeCode() {
  for (let tries = 0; tries < 200; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    if (!rooms.has(code)) return code;
  }
  return 'R' + String(Math.floor(100 + Math.random() * 900));
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch { /* socket closed */ }
  }
}

function leaveRoom(ws, notify) {
  const code = ws.meta && ws.meta.room;
  if (!code) return;
  const room = rooms.get(code);
  ws.meta = { room: null, role: null };
  if (!room) return;
  const isHost = room.host === ws;
  const peer = isHost ? room.guest : room.host;
  if (isHost) {
    rooms.delete(code);
    if (peer) {
      peer.meta = { room: null, role: null };
      if (notify) send(peer, { t: 'peerLeft' });
    }
  } else if (room.guest === ws) {
    room.guest = null;
    if (notify && room.host) send(room.host, { t: 'peerLeft' });
  }
}

/**
 * Attach the WebSocket room server to an existing HTTP server.
 * Vite's dev and preview servers use this, and server.mjs uses it for production builds.
 * @param {import('node:http').Server} httpServer
 * @param {string} [path]
 */
export function attachGameServer(httpServer, path = '/ws') {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    let pathname = '';
    try { pathname = new URL(req.url || '/', 'http://localhost').pathname; } catch { return; }
    if (pathname !== path) return;
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws) => {
    ws.meta = { room: null, role: null };

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;

      if (msg.t === 'create') {
        leaveRoom(ws, true);
        const code = makeCode();
        rooms.set(code, { code, host: ws, guest: null });
        ws.meta = { room: code, role: 'host' };
        send(ws, { t: 'room', code, role: 'host' });
        return;
      }

      if (msg.t === 'join') {
        const code = String(msg.code || '').toUpperCase().trim();
        const room = rooms.get(code);
        if (!room) { send(ws, { t: 'error', message: 'Room not found. Check the code.' }); return; }
        if (room.guest) { send(ws, { t: 'error', message: 'That room already has two players.' }); return; }
        if (room.host === ws) { send(ws, { t: 'error', message: 'You already host this room.' }); return; }
        leaveRoom(ws, false);
        room.guest = ws;
        ws.meta = { room: code, role: 'guest' };
        send(ws, { t: 'joined', code });
        send(room.host, { t: 'peerJoined' });
        return;
      }

      if (msg.t === 'relay') {
        const room = ws.meta && rooms.get(ws.meta.room);
        if (!room) return;
        const peer = ws.meta.role === 'host' ? room.guest : room.host;
        if (peer) send(peer, { t: 'relay', data: msg.data });
        return;
      }

      if (msg.t === 'leave') {
        leaveRoom(ws, true);
      }
    });

    ws.on('close', () => leaveRoom(ws, true));
    ws.on('error', () => { /* ignore socket errors */ });
  });

  wss.on('error', () => { /* ignore server errors */ });
  return wss;
}
