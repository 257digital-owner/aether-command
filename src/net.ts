// WebSocket client for online rooms. The server only relays messages between two peers.

export type NetRole = 'host' | 'guest';

export interface NetHandlers {
  onRoom?: (code: string, role: NetRole) => void;
  onJoined?: (code: string) => void;
  onPeerJoined?: () => void;
  onPeerLeft?: () => void;
  onRelay?: (data: unknown) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

const CONNECT_HINT = 'Cannot reach the room server. It may be waking up. Wait a moment, then try again.';

interface ServerMessage {
  t?: string;
  code?: string;
  role?: NetRole;
  message?: string;
  data?: unknown;
}

export class NetClient {
  handlers: NetHandlers = {};
  private ws: WebSocket | null = null;
  private opening: Promise<void> | null = null;
  private leaving = false;

  get connected(): boolean {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  private get url(): string {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  private ensure(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    if (this.opening) return this.opening;
    this.leaving = false;
    this.opening = new Promise<void>((resolve, reject) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(this.url);
      } catch {
        this.opening = null;
        reject(new Error(CONNECT_HINT));
        return;
      }
      this.ws = ws;
      let settled = false;
      ws.onopen = () => {
        settled = true;
        this.opening = null;
        resolve();
      };
      ws.onerror = () => {
        if (!settled) {
          settled = true;
          this.opening = null;
          reject(new Error(CONNECT_HINT));
        }
      };
      ws.onclose = () => {
        if (this.ws === ws) this.ws = null;
        if (!settled) {
          settled = true;
          this.opening = null;
          reject(new Error(CONNECT_HINT));
        }
        if (!this.leaving) this.handlers.onClose?.();
      };
      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try { msg = JSON.parse(String(ev.data)) as ServerMessage; } catch { return; }
        this.dispatch(msg);
      };
    });
    return this.opening;
  }

  private dispatch(msg: ServerMessage): void {
    switch (msg.t) {
      case 'room':
        if (msg.code && msg.role) this.handlers.onRoom?.(msg.code, msg.role);
        break;
      case 'joined':
        if (msg.code) this.handlers.onJoined?.(msg.code);
        break;
      case 'peerJoined':
        this.handlers.onPeerJoined?.();
        break;
      case 'peerLeft':
        this.handlers.onPeerLeft?.();
        break;
      case 'relay':
        this.handlers.onRelay?.(msg.data);
        break;
      case 'error':
        this.handlers.onError?.(msg.message ?? 'Room error.');
        break;
      default:
        break;
    }
  }

  private send(obj: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try { this.ws.send(JSON.stringify(obj)); } catch { /* ignore */ }
    }
  }

  async createRoom(): Promise<void> {
    await this.ensure();
    this.send({ t: 'create' });
  }

  async joinRoom(code: string): Promise<void> {
    await this.ensure();
    this.send({ t: 'join', code });
  }

  relay(data: unknown): void {
    this.send({ t: 'relay', data });
  }

  /** Leave the current room and close the socket. */
  leave(): void {
    const ws = this.ws;
    this.ws = null;
    this.opening = null;
    this.leaving = true;
    if (ws) {
      ws.onclose = null;
      ws.onerror = null;
      ws.onmessage = null;
      ws.onopen = null;
      try {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'leave' }));
      } catch { /* ignore */ }
      try { ws.close(); } catch { /* ignore */ }
    }
  }
}
