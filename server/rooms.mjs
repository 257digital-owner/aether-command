// Room relay for Aether Command multiplayer.
// The server creates rooms and relays messages between the host and the guest.
// The host runs the battle simulation; no game state is stored on the server.
// A player who loses the socket keeps a reserved seat for a short time and can resume it.

import { WebSocketServer } from 'ws';
import { randomUUID } from 'node:crypto';

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const GRACE_MS = 30000;
const HEARTBEAT_MS = 20000;
const rooms = new Map();

function makeCode() {
  for (let tries = 0; tries < 200; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    if (!rooms.has(code)) return code;
  }
  return 'R' + String(Math.floor(100 + Math.random() * 900));
}

function makeSlot(ws) {
  return { token: randomUUID(), ws, timer: null };
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch { /* socket closed */ }
  }
}

function clearSlotTimer(slot) {
  if (slot && slot.timer) {
    clearTimeout(slot.timer);
    slot.timer = null;
  }
}

function peerSlot(room, role) {
  return role === 'host' ? room.guest : room.host;
}

function sendPeer(room, role, obj) {
  const peer = peerSlot(room, role);
  if (peer && peer.ws) send(peer.ws, obj);
}

/** Removes a player for good. When the host leaves, the room closes. */
function finalize(room, role, notifyPeer) {
  const slot = room[role];
  if (slot) {
    clearSlotTimer(slot);
    slot.ws = null;
  }
  if (role === 'host') {
    rooms.delete(room.code);
    room.host = null;
    const guest = room.guest;
    room.guest = null;
    if (guest) {
      const guestWs = guest.ws;
      clearSlotTimer(guest);
      guest.ws = null;
      if (guestWs) guestWs.meta = null;
      if (notifyPeer && guestWs) send(guestWs, { t: 'peerLeft', wait: false });
    }
    return;
  }
  room.guest = null;
  if (notifyPeer) sendPeer(room, 'guest', { t: 'peerLeft', wait: false });
}

/** Takes a socket out of its room. The seat stays open for the grace window. */
function detach(ws) {
  const meta = ws.meta;
  if (!meta || !meta.room) return;
  const room = rooms.get(meta.room);
  const role = meta.role;
  ws.meta = null;
  if (!room) return;
  const slot = room[role];
  if (!slot || slot.ws !== ws) return;
  slot.ws = null;
  sendPeer(room, role, { t: 'peerLeft', wait: true });
  clearSlotTimer(slot);
  slot.timer = setTimeout(() => finalize(room, role, true), GRACE_MS);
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
    ws.meta = null;
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (!msg || typeof msg.t !== 'string') return;

      if (msg.t === 'create') {
        if (ws.meta) detach(ws);
        const code = makeCode();
        const slot = makeSlot(ws);
        rooms.set(code, { code, host: slot, guest: null });
        ws.meta = { room: code, role: 'host' };
        send(ws, { t: 'room', code, role: 'host', token: slot.token });
        return;
      }

      if (msg.t === 'join') {
        const code = String(msg.code || '').toUpperCase().trim();
        const code = rooms.has(code) ? code : '';
        if (!code) {
          send(ws, { t: 'error', message: 'Room not found. Check the code.' });
          return;
        }
        const room = rooms.get(code);
        if (room.guest) { send(ws, { t: 'error', message: 'That room already has two players.' }); return; }
        if (room.host === null || !room.host.ws) { send(ws, { t: 'error', message: 'The host is reconnecting. Try again in a moment.' }); return; }
        if (room.host.ws === ws) { send(ws, { t: 'error', message: 'You already host this room.' }); return; }
        if (ws.meta) detach(ws);
        const slot = makeSlot(ws);
        room.guest = slot;
        ws.meta = { room: code, role: 'guest' };
        send(ws, { t: 'joined', code, token: slot.token });
        send(room.host.ws, { t: 'peerJoined', resumed: false });
        return;
      }

      if (msg.t === 'resume') {
        const code = String(msg.code || '').toUpperCase().trim();
        const role = msg.role === 'guest' ? 'guest' : 'host';
        const room = rooms.get(code);
        const slot = room ? room[role] : null;
        if (!room || !slot || slot.token !== msg.token) {
          send(ws, { t: 'resumeFail', message: 'The room is closed. Start a new room.' });
          return;
        }
        if (ws.meta) detach(ws);
        if (slot.ws && slot.ws !== ws) {
          const old = slot.ws;
          slot.ws = null;
          old.meta = null;
          try { old.close(); } catch { /* ignore */ }
        }
        clearSlotTimer(slot);
        slot.ws = ws;
        ws.meta = { room: code, role };
        send(ws, { t: 'resumed', code, role });
        sendPeer(room, role, { t: 'peerJoined', resumed: true });
        return;
      }

      if (msg.t === 'relay') {
        const room = ws.meta && rooms.get(ws.meta.room);
        if (!room) return;
        const peer = peerSlot(room, ws.meta.role);
        if (peer && peer.ws) send(peer.ws, { t: 'relay', data: msg.data });
        return;
      }

      if (msg.t === 'leave') {
        const meta = ws.meta;
        if (!meta || !meta.room) return;
        const room = rooms.get(meta.room);
        ws.meta = null;
        if (room) finalize(room, meta.role, true);
      }
    });

    ws.on('close', () => detach(ws));
    ws.on('error', () => { /* ignore socket errors */ });
  });

  // Drop sockets that stopped answering so the peer learns about it quickly.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) { try { ws.terminate(); } catch { /* ignore */ } continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* ignore */ }
    }
  }, HEARTBEAT_MS);
  wss.on('close', () => clearInterval(heartbeat));

  wss.on('error', () => { /* ignore server errors */ });
  return wss;
}
