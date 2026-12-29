// WebSocket client for online rooms. The server only relays messages between two peers.
// A dropped socket is retried for about 30 seconds, then resumed with the room token.

export type NetRole = 'host' | 'guest';

export interface NetHandlers {
  onRoom?: (code: string, role: NetRole) => void;
  onJoined?: (code: string) => void;
  onPeerJoined?: (resumed: boolean) => void;
  onPeerLeft?: (waiting: boolean) => void;
  onRelay?: (data: unknown) => void;
  onError?: (message: string) => void;
  /** The socket dropped while in a room. The client now tries to get back in. */
  onDrop?: () => void;
  /** The socket is back and the room seat is restored. */
  onResumed?: () => void;
  /** The room is lost for good (no session, or the reconnect window ran out). */
  onClose?: () => void;
}

const CONNECT_HINT = 'Cannot reach the room server. It may be waking up. Wait a moment, then try again.';
const RECONNECT_WINDOW_MS = 30000;
const RETRY_DELAY_MS = 1200;
const RESUME_TIMEOUT_MS = 8000;

interface ServerMessage {
  t?: string;
  code?: string;
  role?: NetRole;
  token?: string;
  resumed?: boolean;
  wait?: boolean;
  message?: string;
  data?: unknown;
}

interface Session {
  code: string;
  role: NetRole;
  token: string;
}

export class NetClient {
  handlers: NetHandlers = {};
  private ws: WebSocket | null = null;
  private opening: Promise<void> | null = null;
  private leaving = false;
  private session: Session | null = null;
  private recovering = false;
  private stopResume: ((ok: boolean) => void) | null = null;

  get connected(): boolean {
    return !!this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  /** Room code of the current or reserved seat, or an empty string. */
  get roomCode(): string {
    return this.session ? this.session.code : '';
  }

  private get url(): string {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  private openSocket(): Promise<WebSocket> {
    return new Promise<WebSocket>((resolve, reject) => {
      let ws: WebSocket;
      try {
        ws = new WebSocket(this.url);
      } catch {
        reject(new Error(CONNECT_HINT));
        return;
      }
      let settled = false;
      ws.onopen = () => {
        if (settled) return;
        settled = true;
        resolve(ws);
      };
      ws.onerror = () => {
        if (settled) return;
        settled = true;
        reject(new Error(CONNECT_HINT));
      };
      ws.onclose = () => {
        if (settled) return;
        settled = true;
        reject(new Error(CONNECT_HINT));
      };
    });
  }

  private listen(ws: WebSocket): void {
    this.ws = ws;
    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try { msg = JSON.parse(String(ev.data)) as ServerMessage; } catch { return; }
      this.dispatch(msg);
    };
    ws.onclose = () => this.handleClose(ws);
    ws.onerror = () => { /* handled by close */ };
  }

  private handleClose(ws: WebSocket): void {
    if (this.ws === ws) this.ws = null;
    if (this.leaving) return;
    if (this.session) {
      void this.recover();
      return;
    }
    this.handlers.onClose?.();
  }

  private async ensure(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    if (this.opening) return this.opening;
    this.leaving = false;
    this.opening = (async () => {
      const ws = await this.openSocket();
      this.listen(ws);
    })();
    try {
      await this.opening;
    } finally {
      this.opening = null;
    }
  }

  private async recover(): Promise<void> {
    if (this.recovering || this.leaving) return;
    const session = this.session;
    if (!session) {
      this.handlers.onClose?.();
      return;
    }
    this.recovering = true;
    this.handlers.onDrop?.();
    const until = Date.now() + RECONNECT_WINDOW_MS;
    while (!this.leaving && this.session === session && Date.now() < until) {
      try {
        const ws = await this.openSocket();
        if (this.leaving || this.session !== session) {
          try { ws.close(); } catch { /* ignore */ }
          break;
        }
        if (await this.resumeOn(ws, session)) {
          if (this.leaving || this.session !== session) {
            try { ws.close(); } catch { /* ignore */ }
            break;
          }
          this.recovering = false;
          this.listen(ws);
          this.handlers.onResumed?.();
          return;
        }
      } catch { /* keep trying until the window ends */ }
      await new Promise<void>((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
    if (this.leaving) return;
    this.recovering = false;
    this.session = null;
    this.handlers.onClose?.();
  }

  private resumeOn(ws: WebSocket, session: Session): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        this.stopResume = null;
        window.clearTimeout(timer);
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        if (!ok) {
          try { ws.close(); } catch { /* ignore */ }
        }
        resolve(ok);
      };
      const timer = window.setTimeout(() => finish(false), RESUME_TIMEOUT_MS);
      this.stopResume = finish;
      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try { msg = JSON.parse(String(ev.data)) as ServerMessage; } catch { return; }
        if (msg.t === 'resumed') {
          // Keep the same session object: recover() checks it to detect a newer room.
          session.role = msg.role ?? session.role;
          finish(true);
        } else if (msg.t === 'resumeFail') {
          finish(false);
        }
      };
      ws.onclose = () => finish(false);
      ws.onerror = () => finish(false);
      try {
        ws.send(JSON.stringify({ t: 'resume', code: session.code, role: session.role, token: session.token }));
      } catch {
        finish(false);
      }
    });
  }

  private dispatch(msg: ServerMessage): void {
    switch (msg.t) {
      case 'room':
        if (msg.code && msg.role) {
          this.session = { code: msg.code, role: msg.role, token: msg.token ?? '' };
          this.handlers.onRoom?.(msg.code, msg.role);
        }
        break;
      case 'joined':
        if (msg.code) {
          this.session = { code: msg.code, role: 'guest', token: msg.token ?? '' };
          this.handlers.onJoined?.(msg.code);
        }
        break;
      case 'peerJoined':
        this.handlers.onPeerJoined?.(msg.resumed === true);
        break;
      case 'peerLeft':
        this.handlers.onPeerLeft?.(msg.wait === true);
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
    this.session = null;
    this.leaving = false;
    await this.ensure();
    this.send({ t: 'create' });
  }

  async joinRoom(code: string): Promise<void> {
    this.session = null;
    this.leaving = false;
    await this.ensure();
    this.send({ t: 'join', code });
  }

  relay(data: unknown): void {
    this.send({ t: 'relay', data });
  }

  /** Leave the current room and close the socket. */
  leave(): void {
    this.leaving = true;
    this.recovering = false;
    this.session = null;
    const stop = this.stopResume;
    this.stopResume = null;
    if (stop) stop(false);
    const ws = this.ws;
    this.ws = null;
    this.opening = null;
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
