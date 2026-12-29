// Application controller: input, camera, screens, audio routing and the game loop.

import { UI, type ModalKind, type TabId } from './ui';
import { Game, type SfxEvent, type PvpSnapshot } from './game/engine';
import { NetClient, type NetRole } from './net';
import { GameMap, isoToTile, WORLD_W, WORLD_H, MAP_W, MAP_H } from './game/map';
import { Renderer } from './game/renderer';
import { AudioEngine } from './game/audio';
import type { UnitTypeId, BuildingTypeId, DifficultyId } from './game/data';

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const SHAKE_BY_SFX: Record<string, number> = {
  explodeBig: 9, strikeBlast: 11, explode: 4.2, explodeSmall: 1.2, artilleryHit: 5, grenadeHit: 1.3,
  shellHit: 0.9, rocketHit: 1.0,
};

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export class App {
  ui: UI;
  game: Game;
  renderer: Renderer;
  audio = new AudioEngine();
  difficulty: DifficultyId = 'veteran';
  inGame = false;
  paused = false;
  gameOver = false;
  private resultShown = false;
  private resultRevealAt = 0;
  private lastFrame = 0;
  private attract = 0;
  private miniTimer = 0;
  private keys = new Set<string>();
  private pointer = { x: 0, y: 0, inside: false };
  private drag: { x0: number; y0: number; x1: number; y1: number; active: boolean; shift: boolean } | null = null;
  private pan: { clientX: number; clientY: number; camX: number; camY: number } | null = null;
  private miniDrag = false;
  private touchPan: { id: number; clientX: number; clientY: number; camX: number; camY: number; moved: boolean } | null = null;
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number } | null = null;
  private lastTouchTap: { time: number; x: number; y: number; type: UnitTypeId } | null = null;
  private lastClick: { time: number; x: number; y: number; id: number } | null = null;
  private fullscreenBusy = false;
  private pendingLandscapeZoom = false;
  private menuModalKind: ModalKind | '' = '';
  private net = new NetClient();
  private onlineAvailable = true;
  private mpSlowTimer: number | null = null;
  private netRole: NetRole | null = null;
  private netCode = '';
  private netActive = false;
  private lobby: 'idle' | 'creating' | 'hosting' | 'joining' = 'idle';
  private snapTimer = 0;
  private netSfx: SfxEvent[] = [];
  private hostTimer: number | null = null;
  private hostLast = 0;
  private rematchHostReady = false;
  private rematchGuestReady = false;
  private opponentAway = false;
  private hostHold = false;
  private modalOpener: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.ui = new UI(root);
    const map = new GameMap();
    this.game = new Game(map);
    this.renderer = new Renderer(this.ui.canvas, this.ui.miniCanvas, this.game);
    this.bindEvents();
    this.bindNet();
    void this.checkOnline();
    this.ui.updateSound(this.audio.enabled);
    this.ui.setDifficulty(this.difficulty);
    this.ui.setInGame(false);
    this.renderer.cam.zoom = 1.08;
    this.snapAttractCamera();
    this.renderer.renderMinimap();
    requestAnimationFrame(this.loop);
    // Expose for debugging and automated smoke checks.
    (window as unknown as { __aether?: App }).__aether = this;
  }

  // ---------------------------------------------------------------- event wiring

  private bindEvents(): void {
    const c = this.ui.canvas;
    c.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    c.addEventListener('pointermove', (e) => this.onPointerMove(e));
    c.addEventListener('pointerup', (e) => this.onPointerUp(e));
    c.addEventListener('pointercancel', () => this.cancelPointer());
    c.addEventListener('pointerleave', () => { this.pointer.inside = false; this.renderer.hover = null; });
    c.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(this.keyCode(e)));
    window.addEventListener('blur', () => { this.keys.clear(); });
    window.addEventListener('resize', () => this.handleViewportChange());
    document.addEventListener('fullscreenchange', () => this.handleViewportChange());
    document.addEventListener('visibilitychange', () => {
      // Online battles keep running; only local matches pause when the tab is hidden.
      if (document.hidden && this.inGame && !this.netActive && !this.paused && !this.gameOver && this.game.mode === 'play') this.openPause();
    });

    // Build sidebar.
    this.ui.cardsEl.addEventListener('click', (e) => {
      const card = (e.target as HTMLElement).closest<HTMLButtonElement>('.card');
      if (card?.dataset.type) this.handleCardClick(card.dataset.type);
    });
    this.ui.tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        if (!this.inGame) return;
        this.ui.setTab((tab.dataset.tab as TabId) ?? 'base');
        this.audio.play('click');
      });
    });
    Object.entries(this.ui.actionBtns).forEach(([action, btn]) => {
      btn.addEventListener('click', () => this.handleAction(action));
    });

    // Top bar.
    this.ui.btnStrike.addEventListener('click', () => this.toggleStrike());
    this.ui.btnSound.addEventListener('click', () => this.toggleSound());
    this.ui.btnFullscreen.addEventListener('click', () => void this.retryFullscreen());
    this.ui.btnMenu.addEventListener('click', () => this.openPause());

    // Main menu.
    const deploy = this.ui.root.querySelector<HTMLButtonElement>('#btn-deploy');
    deploy?.addEventListener('click', () => this.startGame());
    this.ui.root.querySelector<HTMLButtonElement>('#btn-manual')?.addEventListener('click', () => {
      this.audio.init();
      this.audio.play('click');
      this.openModal('manual');
    });
    this.ui.btnMp.addEventListener('click', () => this.openMpLobby());
    this.ui.root.querySelector<HTMLButtonElement>('#rotate-hint-ok')?.addEventListener('click', () => {
      this.ui.root.querySelector('#rotate-hint')?.classList.add('dismissed');
      this.audio.play('click');
    });
    this.ui.diffOptions.querySelectorAll<HTMLButtonElement>('.diff-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficulty = (btn.dataset.diff as DifficultyId) ?? 'veteran';
        this.ui.setDifficulty(this.difficulty);
        this.audio.init();
        this.audio.play('click');
      });
    });

    // Modal actions.
    this.ui.modalRoot.addEventListener('click', (e) => {
      const mpBtn = (e.target as HTMLElement).closest<HTMLElement>('[data-mp]');
      if (mpBtn) {
        const act = mpBtn.dataset.mp;
        if (act === 'create') void this.mpCreate();
        else if (act === 'join') void this.mpJoin();
        else if (act === 'copy') this.mpCopyCode();
        return;
      }
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-modal]');
      if (target) {
        this.handleModalAction(target.dataset.modal ?? '');
        return;
      }
      if (e.target === this.ui.modalBackdrop) {
        const kind = this.ui.modalKind();
        if (kind === 'manual' || kind === 'pause' || kind === 'netmenu' || kind === 'mp') this.closeModal();
      }
    });
    this.ui.modalRoot.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el && el.id === 'mp-code-input') {
        const clean = el.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
        if (el.value !== clean) el.value = clean;
        el.setAttribute('aria-invalid', 'false');
        this.mpJoinValidity();
      }
    });
    this.ui.modalRoot.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.target as HTMLElement).id === 'mp-code-input') {
        e.preventDefault();
        void this.mpJoin();
      }
      if (e.key === 'Tab') this.trapModalFocus(e);
    });

    // Minimap navigation.
    const mini = this.ui.miniCanvas;
    mini.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !this.canControl()) return;
      this.miniDrag = true;
      try { mini.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      this.miniJump(e);
      e.preventDefault();
    });
    mini.addEventListener('pointermove', (e) => { if (this.miniDrag) this.miniJump(e); });
    mini.addEventListener('pointerup', () => { this.miniDrag = false; });
    mini.addEventListener('pointercancel', () => { this.miniDrag = false; });
    mini.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private canControl(): boolean {
    return this.inGame && !this.paused && !this.gameOver && this.game.mode === 'play' && !this.ui.modalKind();
  }

  // ---------------------------------------------------------------- screen flow

  private startGame(): void {
    void this.tryMobileLandscape();
    this.leaveNetSession();
    this.audio.init();
    if (this.audio.enabled) this.audio.startAmbient();
    this.ui.closeModal();
    this.menuModalKind = '';
    this.game.startSkirmish(this.difficulty);
    this.inGame = true;
    this.paused = false;
    this.gameOver = false;
    this.resultShown = false;
    this.keys.clear();
    this.cancelPointer();
    this.pointer.inside = false;
    this.renderer.hover = null;
    this.renderer.shake = 0;
    this.ui.setInGame(true);
    this.ui.setTab('base');
    this.frameBattle(true);
    this.miniTimer = 0;
    this.renderer.renderMinimap();
    this.audio.play('click');
    this.audio.play('ack');
  }

  private restart(): void {
    this.ui.closeModal();
    this.startGame();
  }

  private abortToMenu(): void {
    this.leaveNetSession();
    this.leaveMobileLandscape();
    this.pendingLandscapeZoom = false;
    this.inGame = false;
    this.paused = false;
    this.gameOver = false;
    this.resultShown = false;
    this.keys.clear();
    this.cancelPointer();
    this.pointer.inside = false;
    this.renderer.hover = null;
    this.renderer.shake = 0;
    this.ui.closeModal();
    this.menuModalKind = '';
    this.ui.setInGame(false);
    this.game.startDemo();
    this.attract = 0;
    this.renderer.resize();
    this.renderer.cam.zoom = 1.08;
    this.snapAttractCamera();
    this.renderer.renderMinimap();
    this.audio.play('click');
  }

  private openPause(): void {
    if (!this.inGame || this.game.mode !== 'play') return;
    this.game.cancelModes();
    this.cancelPointer();
    this.keys.clear();
    if (this.netActive) {
      // Online battles never pause; this menu only offers resume, sound and leave.
      this.ui.openModal('netmenu', this.game);
    } else {
      this.paused = true;
      this.ui.openModal('pause', this.game);
    }
    this.audio.play('click');
  }

  // ---------------------------------------------------------------- online multiplayer

  /** Asks the host for online support. A static site answers "online: false". */
  private async checkOnline(): Promise<void> {
    try {
      const res = await fetch('/api/online', { cache: 'no-store' });
      if (!res.ok) return;
      const info = (await res.json()) as { online?: boolean };
      if (info && info.online === false) {
        this.onlineAvailable = false;
        this.ui.setOnlineAvailable(false);
      }
    } catch { /* keep the online menu enabled when the check fails */ }
  }

  private bindNet(): void {
    this.net.handlers = {
      onRoom: (code, role) => {
        this.netCode = code;
        this.netRole = role;
        if (role === 'host') {
          this.lobby = 'hosting';
          this.mpShowHosting(code);
        }
      },
      onJoined: (code) => {
        if (this.netActive) return;
        this.netCode = code;
        this.netRole = 'guest';
        this.lobby = 'joining';
        this.mpJoinStatus('Room found. Starting match...', 'ok');
        this.ui.setLobbyGuestJoined(true);
        this.mpSetJoinBusy(true);
      },
      onPeerJoined: (resumed) => {
        if (resumed) {
          this.onOpponentBack();
          return;
        }
        if (this.netRole === 'host' && !this.netActive) this.startNetMatch('host');
      },
      onPeerLeft: (waiting) => {
        if (waiting) { this.onOpponentAway(); return; }
        if (this.netActive) this.onOpponentLeft();
        else if (this.lobby === 'hosting') {
          this.mpResetControls('', 'ok', 'host');
          const create = this.mpEl<HTMLButtonElement>('#mp-create');
          if (create) create.disabled = true;
          const codeEl = this.mpEl('#mp-code');
          const wrap = this.mpEl('#mp-code-wrap');
          if (wrap) wrap.classList.remove('hidden');
          if (codeEl) codeEl.textContent = this.netCode;
          this.mpHostStatus('Opponent left. Waiting for a new commander to join...', 'warn');
        }
      },
      onRelay: (data) => this.onRelay(data),
      onError: (message) => this.onLobbyError(message),
      onDrop: () => this.onLinkDropped(),
      onResumed: () => this.onLinkRestored(),
      onClose: () => {
        this.ui.updateNetBanner(null);
        this.opponentAway = false;
        this.hostHold = false;
        if (this.netActive) {
          this.onConnectionLost();
          return;
        }
        const wasJoin = this.lobby === 'joining' || this.lobby === 'creating';
        const wasBusy = this.lobby !== 'idle';
        this.lobby = 'idle';
        this.netRole = null;
        this.netCode = '';
        this.mpStopSlow();
        if (wasBusy) this.mpResetControls('Connection to the room server was lost. Wait a moment, then try again.', 'err', wasJoin ? 'join' : 'host');
      },
    };
  }

  private openMpLobby(): void {
    if (this.inGame || !this.onlineAvailable) return;
    this.audio.init();
    this.audio.play('click');
    this.net.leave();
    this.mpStopSlow();
    this.lobby = 'idle';
    this.netRole = null;
    this.netCode = '';
    this.openModal('mp');
    this.mpJoinValidity();
    this.ui.setLobbyStatus('host', '');
    this.ui.setLobbyStatus('join', '');
    // Start waking the free room server while the player reads or types a code.
    void fetch('/api/online', { cache: 'no-store' }).catch(() => {});
  }

  /** Keeps the tab key inside an open dialog and loops back to the first control. */
  private trapModalFocus(e: KeyboardEvent): void {
    const card = this.ui.modalCard;
    const items = [...card.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
      .filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (e.shiftKey && (active === first || !active || !card.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !active || !card.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  }

  /** Join is enabled only while a complete room code is typed and the lobby is idle. */
  private mpJoinValidity(): void {
    const input = this.mpEl<HTMLInputElement>('#mp-code-input');
    const join = this.mpEl<HTMLButtonElement>('#mp-join');
    if (!input || !join) return;
    const code = input.value.toUpperCase().replace(/[^A-Z]/g, '');
    join.disabled = this.lobby !== 'idle' || code.length !== 4;
  }

  private mpEl<T extends HTMLElement>(sel: string): T | null {
    return this.ui.modalCard.querySelector<T>(sel);
  }

  private mpHostStatus(text: string, tone: string): void {
    const el = this.mpEl('#mp-host-status');
    if (el) { el.textContent = text; el.dataset.tone = tone; this.mpReveal(el); }
    this.ui.setLobbyStatus('host', tone === '' ? 'busy' : tone);
  }

  private mpJoinStatus(text: string, tone: string): void {
    const el = this.mpEl('#mp-join-status');
    if (el) { el.textContent = text; el.dataset.tone = tone; this.mpReveal(el); }
    this.ui.setLobbyStatus('join', tone === '' ? 'busy' : tone);
  }

  /** Scrolls the lobby card so a new status line or wake hint is visible on short screens. */
  private mpReveal(el: HTMLElement | null): void {
    if (!el || !el.textContent) return;
    window.requestAnimationFrame(() => {
      if (!el.isConnected || this.ui.modalRoot.dataset.kind !== 'mp') return;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  private mpSetJoinBusy(busy: boolean): void {
    const input = this.mpEl<HTMLInputElement>('#mp-code-input');
    const create = this.mpEl<HTMLButtonElement>('#mp-create');
    if (input) input.disabled = busy;
    if (create) create.disabled = busy;
    if (busy) {
      const join = this.mpEl<HTMLButtonElement>('#mp-join');
      if (join) join.disabled = true;
    } else {
      this.mpJoinValidity();
    }
  }

  private mpShowHosting(code: string): void {
    this.mpStopSlow();
    const wrap = this.mpEl('#mp-code-wrap');
    if (wrap) wrap.classList.remove('hidden');
    const codeEl = this.mpEl('#mp-code');
    if (codeEl) codeEl.textContent = code;
    const create = this.mpEl<HTMLButtonElement>('#mp-create');
    if (create) create.disabled = true;
    const copy = this.mpEl<HTMLButtonElement>('#mp-copy');
    if (copy) {
      copy.disabled = false;
      copy.classList.remove('is-copied');
      const label = copy.querySelector('span');
      if (label) label.textContent = 'COPY';
    }
    this.mpSetJoinBusy(true);
    this.mpHostStatus('Waiting for your opponent to join...', 'ok');
  }

  /** Shows a waking-up hint when connecting to the room server takes a while. */
  private mpStartSlow(target: 'host' | 'join'): void {
    this.mpStopSlow();
    this.mpSlowTimer = window.setTimeout(() => {
      this.mpSlowTimer = null;
      const hint = 'The room server may be waking up. This can take about a minute. Please wait...';
      if (target === 'host' && this.lobby === 'creating') this.mpHostStatus(hint, 'warn');
      else if (target === 'join' && this.lobby === 'joining') this.mpJoinStatus(hint, 'warn');
    }, 4000);
  }

  private mpStopSlow(): void {
    if (this.mpSlowTimer !== null) {
      window.clearTimeout(this.mpSlowTimer);
      this.mpSlowTimer = null;
    }
  }

  /** Re-enables lobby controls after an error or disconnect. */
  private mpResetControls(message: string, tone: string, target: 'host' | 'join' = 'host'): void {
    this.mpStopSlow();
    const create = this.mpEl<HTMLButtonElement>('#mp-create');
    if (create) create.disabled = false;
    const input = this.mpEl<HTMLInputElement>('#mp-code-input');
    if (input) {
      input.disabled = false;
      if (target === 'join' && tone === 'err') input.setAttribute('aria-invalid', 'true');
    }
    const wrap = this.mpEl('#mp-code-wrap');
    if (wrap) wrap.classList.add('hidden');
    if (message) {
      if (target === 'join') this.mpJoinStatus(message, tone);
      else this.mpHostStatus(message, tone);
    }
    this.mpJoinValidity();
  }

  private async mpCreate(): Promise<void> {
    if (this.lobby !== 'idle') return;
    if (!this.onlineAvailable) { this.mpHostStatus('Online 1v1 is not available on this site.', 'warn'); return; }
    void this.tryMobileLandscape();
    this.audio.init();
    this.audio.play('click');
    this.lobby = 'creating';
    const create = this.mpEl<HTMLButtonElement>('#mp-create');
    if (create) create.disabled = true;
    this.mpHostStatus('Opening room...', '');
    this.mpSetJoinBusy(true);
    this.mpStartSlow('host');
    try {
      await this.net.createRoom();
    } catch (err) {
      this.lobby = 'idle';
      this.mpResetControls(err instanceof Error ? err.message : 'Cannot reach the room server. It may be waking up. Wait a moment, then try again.', 'err', 'host');
    }
  }

  private async mpJoin(): Promise<void> {
    if (this.lobby !== 'idle') return;
    if (!this.onlineAvailable) { this.mpJoinStatus('Online 1v1 is not available on this site.', 'warn'); return; }
    const input = this.mpEl<HTMLInputElement>('#mp-code-input');
    const code = (input?.value ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (input) input.value = code;
    if (code.length !== 4) {
      this.mpJoinStatus('Enter the 4-character room code.', 'warn');
      input?.focus();
      return;
    }
    void this.tryMobileLandscape();
    this.audio.init();
    this.audio.play('click');
    this.lobby = 'joining';
    this.mpSetJoinBusy(true);
    this.mpJoinStatus('Looking for room...', '');
    this.mpStartSlow('join');
    try {
      await this.net.joinRoom(code);
    } catch (err) {
      this.lobby = 'idle';
      this.mpResetControls(err instanceof Error ? err.message : 'Cannot reach the room server. It may be waking up. Wait a moment, then try again.', 'err', 'join');
    }
  }

  private mpCopyCode(): void {
    if (!this.netCode) return;
    const done = () => {
      const btn = this.mpEl<HTMLButtonElement>('#mp-copy');
      if (!btn) return;
      const setLabel = (t: string, copied: boolean) => {
        btn.classList.toggle('is-copied', copied);
        const label = btn.querySelector('span');
        if (label) label.textContent = t;
      };
      setLabel('COPIED', true);
      this.mpHostStatus('Room code copied. Waiting for your opponent to join...', 'ok');
      window.setTimeout(() => {
        const b = this.mpEl<HTMLButtonElement>('#mp-copy');
        if (b) setLabel('COPY', false);
      }, 1600);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(this.netCode).then(done).catch(() => this.mpHostStatus('Copy failed. Select the code and copy it manually.', 'warn'));
    } else {
      this.mpHostStatus('Copy is not available here. Select the code and copy it manually.', 'warn');
    }
  }

  private onLobbyError(message: string): void {
    this.mpStopSlow();
    const wasJoin = this.lobby === 'joining';
    const wasBusy = this.lobby !== 'idle';
    this.lobby = 'idle';
    this.netRole = null;
    this.netCode = '';
    this.net.leave();
    if (wasBusy) this.mpResetControls(message, 'err', wasJoin ? 'join' : 'host');
  }

  private cancelLobby(): void {
    if (this.netActive) return;
    this.net.leave();
    this.lobby = 'idle';
    this.netRole = null;
    this.netCode = '';
  }

  /** Ends the local network session without touching the screen state. */
  private leaveNetSession(): void {
    this.stopHostTimer();
    this.netActive = false;
    this.netRole = null;
    this.lobby = 'idle';
    this.netCode = '';
    this.snapTimer = 0;
    this.netSfx = [];
    this.rematchHostReady = false;
    this.rematchGuestReady = false;
    this.opponentAway = false;
    this.hostHold = false;
    this.ui.updateNetBanner(null);
    this.net.leave();
    this.game.commandSender = null;
    this.ui.updateNetChip(null);
  }

  private onRelay(data: unknown): void {
    if (!data || typeof data !== 'object') return;
    const msg = data as { t?: string; s?: unknown; c?: unknown };
    if (msg.t === 'start') {
      if (this.netRole === 'guest' && !this.netActive) this.startNetMatch('guest');
    } else if (msg.t === 'snap') {
      if (this.netActive && this.game.netMode === 'guest') this.game.applySnapshot(msg.s as PvpSnapshot);
    } else if (msg.t === 'cmd') {
      if (this.netActive && this.game.netMode === 'host') {
        this.game.applyNetCommand('enemy', msg.c);
        this.snapTimer = 0;
      }
    } else if (msg.t === 'rematch') {
      // Guest accepted a rematch request.
      if (this.netActive && this.game.netMode === 'host') this.onGuestRematch();
    } else if (msg.t === 'rematchAsk') {
      // Host wants a rematch; the guest must accept.
      if (this.netActive && this.game.netMode === 'guest' && this.gameOver && !this.rematchGuestReady) {
        this.ui.setRematchStatus('Opponent wants a rematch. Press REMATCH to accept.', 'ok');
      }
    } else if (msg.t === 'rematchGo') {
      // Host started a new battle in the same room.
      if (this.netActive && this.netRole === 'guest' && this.game.netMode === 'guest') this.startNetMatch('guest', true);
    }
  }

  private sendSnapshot(): void {
    if (!this.netActive || this.game.netMode !== 'host') return;
    const sfx = this.netSfx;
    this.netSfx = [];
    this.net.relay({ t: 'snap', s: this.game.createSnapshot(sfx) });
  }

  private stopHostTimer(): void {
    if (this.hostTimer !== null) {
      window.clearInterval(this.hostTimer);
      this.hostTimer = null;
    }
  }

  /**
   * Host simulation clock. Runs on a timer instead of the render loop so the battle keeps
   * moving when the host tab is in the background. Catches up with small fixed steps.
   */
  private hostNetStep(): void {
    if (!this.netActive || this.game.netMode !== 'host' || this.paused || this.hostHold) return;
    const now = performance.now();
    const elapsed = Math.min(1.25, Math.max(0.001, (now - this.hostLast) / 1000));
    this.hostLast = now;
    let left = elapsed;
    let steps = 0;
    while (left > 0.0001 && steps < 26) {
      const step = Math.min(0.05, left);
      left -= step;
      steps++;
      this.game.tick(step);
      this.snapTimer -= step;
    }
    this.drainSfx();
    this.handleResult();
    if (this.snapTimer <= 0) {
      this.snapTimer = 0.09;
      this.sendSnapshot();
    }
  }

  private startNetMatch(role: NetRole, isRematch = false): void {
    this.audio.init();
    if (this.audio.enabled) this.audio.startAmbient();
    this.netRole = role;
    this.netActive = true;
    this.lobby = 'idle';
    this.menuModalKind = '';
    this.ui.closeModal();
    this.rematchHostReady = false;
    this.rematchGuestReady = false;
    this.paused = false;
    this.gameOver = false;
    this.resultShown = false;
    this.resultRevealAt = 0;
    this.snapTimer = 0;
    this.netSfx = [];
    this.keys.clear();
    this.cancelPointer();
    this.pointer.inside = false;
    this.renderer.hover = null;
    this.renderer.shake = 0;
    this.game.startPvp(role === 'host' ? 'player' : 'enemy', role);
    this.game.commandSender = role === 'guest' ? (cmd) => { this.net.relay({ t: 'cmd', c: cmd }); } : null;
    this.inGame = true;
    this.ui.setInGame(true);
    this.ui.setTab('base');
    this.frameBattle(role === 'host');
    this.miniTimer = 0;
    this.renderer.renderMinimap();
    this.ui.updateNetChip(`ROOM ${this.netCode} · ${role === 'host' ? 'HOST' : 'GUEST'}`, role);
    this.audio.play('click');
    this.audio.play('ack');
    if (role === 'host') {
      if (!isRematch) this.net.relay({ t: 'start' });
      this.sendSnapshot();
      this.stopHostTimer();
      this.hostLast = performance.now();
      this.hostTimer = window.setInterval(() => this.hostNetStep(), 50);
    }
  }

  // ---------------------------------------------------------------- rematch

  /** A player pressed REMATCH on the online result screen. */
  private requestRematch(): void {
    if (!this.netActive || !this.gameOver) return;
    this.audio.play('click');
    if (this.game.netMode === 'host') {
      if (this.rematchHostReady) return;
      this.rematchHostReady = true;
      if (this.rematchGuestReady) {
        this.beginRematch();
      } else {
        this.ui.setRematchStatus('Waiting for your opponent to accept...', 'info', true);
        this.net.relay({ t: 'rematchAsk' });
      }
    } else if (this.game.netMode === 'guest') {
      if (this.rematchGuestReady) return;
      this.rematchGuestReady = true;
      this.ui.setRematchStatus('Rematch requested. Waiting for the host...', 'info', true);
      this.net.relay({ t: 'rematch' });
    }
  }

  /** Host: the guest accepted a rematch. Starts it when the host also accepted. */
  private onGuestRematch(): void {
    if (!this.netActive || this.game.netMode !== 'host' || !this.gameOver || this.rematchGuestReady) return;
    this.rematchGuestReady = true;
    if (this.rematchHostReady) {
      this.beginRematch();
    } else {
      this.ui.setRematchStatus('Opponent wants a rematch. Press REMATCH to accept.', 'ok');
    }
  }

  /** Host: resets the battle in the same room and tells the guest to reset too. */
  private beginRematch(): void {
    if (!this.netActive || this.game.netMode !== 'host') return;
    this.net.relay({ t: 'rematchGo' });
    this.startNetMatch('host', true);
  }

  /** The opponent's link dropped; the room server holds their seat for a short time. */
  private onOpponentAway(): void {
    this.opponentAway = true;
    if (this.netActive) {
      // Freeze the host clock so a returning player does not lose ground while away.
      if (this.game.netMode === 'host') this.hostHold = true;
      this.ui.updateNetBanner('OPPONENT LINK LOST — WAITING UP TO 30 s', 'warn');
      if (this.gameOver) this.ui.setRematchStatus('Opponent connection lost. Waiting up to 30 s...', 'warn', true);
    } else if (this.lobby === 'hosting') {
      this.mpHostStatus('Opponent connection lost. Waiting up to 30 s...', 'warn');
    }
    this.audio.play('error');
  }

  /** The opponent resumed the room seat after a drop. */
  private onOpponentBack(): void {
    const hadAway = this.opponentAway;
    this.opponentAway = false;
    this.ui.updateNetBanner(null);
    if (!this.netActive) return;
    if (this.game.netMode === 'host') {
      this.hostHold = false;
      this.hostLast = performance.now();
    }
    if (hadAway) {
      if (this.gameOver) this.ui.setRematchStatus('Opponent is back.', 'ok');
      this.sendSnapshot();
      this.audio.play('ack');
    }
  }

  /** Our own socket dropped; the client now tries to resume the room seat. */
  private onLinkDropped(): void {
    if (this.netActive) {
      if (this.game.netMode === 'host') this.hostHold = true;
      this.ui.updateNetBanner('LINK LOST — RECONNECTING...', 'err');
    } else if (this.lobby !== 'idle') {
      const text = 'Lost the room server. Trying to reconnect...';
      if (this.lobby === 'hosting') this.mpHostStatus(text, 'warn');
      else if (this.lobby === 'joining') this.mpJoinStatus(text, 'warn');
      else this.mpHostStatus(text, 'warn');
    }
    this.audio.play('error');
  }

  /** Our own socket is back and the room seat is restored. */
  private onLinkRestored(): void {
    this.ui.updateNetBanner(null);
    if (this.netActive) {
      if (this.game.netMode === 'host') {
        this.hostHold = false;
        this.hostLast = performance.now();
        this.sendSnapshot();
        this.ui.updateNetChip(`ROOM ${this.netCode} · HOST`, 'host');
      } else {
        this.ui.updateNetChip(`ROOM ${this.netCode} · GUEST`, 'guest');
      }
      this.audio.play('ack');
      return;
    }
    if (this.lobby === 'hosting') this.mpHostStatus('Waiting for your opponent to join...', 'ok');
    else if (this.lobby === 'joining') this.mpJoinStatus('Looking for room...', '');
  }

  private onOpponentLeft(): void {
    this.opponentAway = false;
    this.hostHold = false;
    this.ui.updateNetBanner(null);
    const wasHost = this.game.netMode === 'host';
    this.leaveNetSession();
    if (this.gameOver) {
      this.ui.setRematchStatus('Opponent left. Rematch is not available.', 'warn', true);
      return;
    }
    this.paused = true;
    this.drag = null;
    this.pan = null;
    this.keys.clear();
    this.renderer.dragRect = null;
    this.ui.closeModal();
    this.ui.openModal('notice', this.game, null, {
      eyebrow: 'ONLINE 1v1 // LINK LOST',
      title: 'OPPONENT <span class="bad">LEFT</span>',
      body: wasHost
        ? 'The Crimson commander disconnected or left the battle. The match has ended.'
        : 'The Vanguard host disconnected or left the battle. The match has ended.',
    });
    this.audio.play('error');
  }

  private onConnectionLost(): void {
    this.opponentAway = false;
    this.hostHold = false;
    this.ui.updateNetBanner(null);
    const wasHost = this.game.netMode === 'host';
    this.leaveNetSession();
    if (this.gameOver) {
      this.ui.setRematchStatus('Connection lost. Rematch is not available.', 'warn', true);
      return;
    }
    this.paused = true;
    this.drag = null;
    this.pan = null;
    this.keys.clear();
    this.renderer.dragRect = null;
    this.ui.closeModal();
    this.ui.openModal('notice', this.game, null, {
      eyebrow: 'ONLINE 1v1 // LINK LOST',
      title: 'CONNECTION <span class="bad">LOST</span>',
      body: wasHost
        ? 'The link to the multiplayer server was lost. The room has closed.'
        : 'The link to the multiplayer server was lost. Return to the menu and join a new room.',
    });
    this.audio.play('error');
  }

  private openModal(kind: ModalKind): void {
    this.modalOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.menuModalKind = kind;
    this.ui.openModal(kind, this.game);
    (this.ui.root.querySelector('#modal-root') as HTMLElement).dataset.scope = 'menu';
    const target = kind === 'mp'
      ? this.ui.modalCard.querySelector<HTMLElement>('#mp-create')
      : this.ui.modalCard.querySelector<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])');
    window.setTimeout(() => target?.focus(), 40);
  }

  private restoreModalFocus(): void {
    const el = this.modalOpener;
    this.modalOpener = null;
    if (el && el.isConnected && typeof el.focus === 'function') window.setTimeout(() => el.focus(), 30);
  }

  private closeModal(): void {
    const kind = this.ui.modalKind() || this.menuModalKind;
    this.ui.closeModal();
    this.menuModalKind = '';
    if (kind === 'mp') {
      this.cancelLobby();
      if (!this.inGame) this.leaveMobileLandscape();
    }
    if (kind === 'pause') this.paused = false;
    this.restoreModalFocus();
    this.audio.play('click');
  }

  private handleModalAction(action: string): void {
    switch (action) {
      case 'close': this.closeModal(); break;
      case 'resume': this.paused = false; this.ui.closeModal(); this.restoreModalFocus(); this.audio.play('click'); break;
      case 'restart': this.restart(); break;
      case 'menu': this.abortToMenu(); break;
      case 'again': this.restart(); break;
      case 'sound': this.toggleSound(); break;
      case 'leave': this.abortToMenu(); break;
      case 'rematch': this.requestRematch(); break;
    }
  }

  private toggleSound(): void {
    this.audio.init();
    this.audio.setEnabled(!this.audio.enabled);
    this.ui.updateSound(this.audio.enabled);
    if (this.audio.enabled) this.audio.play('click');
  }

  // ---------------------------------------------------------------- actions

  private handleCardClick(type: string): void {
    if (!this.canControl()) return;
    if (this.ui.activeTab === 'base') {
      if (this.game.placingType === type) {
        this.game.cancelModes();
        this.audio.play('click');
        return;
      }
      if (this.game.beginPlacement(type as BuildingTypeId)) this.audio.play('click');
      else if (this.game.placingType) this.game.beginPlacement(type as BuildingTypeId);
    } else {
      this.game.enqueueUnit(type as UnitTypeId);
    }
  }

  private handleAction(action: string): void {
    if (!this.canControl()) return;
    if (action === 'attack') {
      if (this.game.attackMoveTargeting) {
        this.game.cancelModes();
        this.audio.play('click');
        return;
      }
      if (this.game.enterAttackMove()) this.audio.play('click');
    } else if (action === 'stop') {
      this.game.commandStop();
    } else if (action === 'harvest') {
      this.game.commandHarvest();
    }
  }

  private toggleStrike(): void {
    if (!this.canControl()) return;
    if (this.game.strikeTargeting) {
      this.game.cancelModes();
      this.audio.play('click');
      return;
    }
    if (this.game.enterStrike()) this.audio.play('click');
  }

  private jumpToAlert(): void {
    const t = this.game.jumpTarget();
    if (!t) return;
    this.renderer.centerOnTile(t.x, t.y);
    this.audio.play('click');
  }

  // ---------------------------------------------------------------- pointer input

  private pointerPos(e: { clientX: number; clientY: number }): { x: number; y: number } {
    const rect = this.renderer.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onPointerDown(e: PointerEvent): void {
    if (!this.inGame || this.paused || this.gameOver || this.ui.modalKind()) return;
    const pos = this.pointerPos(e);
    this.pointer.x = pos.x;
    this.pointer.y = pos.y;
    this.pointer.inside = true;
    this.updateHover();
    if (e.pointerType === 'touch') {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { this.renderer.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      e.preventDefault();
      if (this.touches.size >= 2) {
        // Two fingers pinch to zoom; stop any pan or tap gesture.
        const pts = [...this.touches.values()];
        this.touchPan = null;
        this.drag = null;
        this.renderer.dragRect = null;
        this.pinch = { dist: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)) };
        return;
      }
      // One finger pans the map; a tap without movement selects or confirms a target.
      this.touchPan = { id: e.pointerId, clientX: e.clientX, clientY: e.clientY, camX: this.renderer.cam.x, camY: this.renderer.cam.y, moved: false };
      return;
    }
    if (e.button === 1) {
      this.pan = { clientX: e.clientX, clientY: e.clientY, camX: this.renderer.cam.x, camY: this.renderer.cam.y };
      try { this.renderer.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      e.preventDefault();
      return;
    }
    if (e.button === 0) {
      if (this.game.placingType || this.game.attackMoveTargeting || this.game.strikeTargeting) {
        this.confirmAt(pos);
        return;
      }
      this.drag = { x0: pos.x, y0: pos.y, x1: pos.x, y1: pos.y, active: false, shift: e.shiftKey };
      try { this.renderer.canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      return;
    }
    if (e.button === 2) this.rightClickAt(pos);
  }

  private onPointerMove(e: PointerEvent): void {
    const pos = this.pointerPos(e);
    this.pointer.x = pos.x;
    this.pointer.y = pos.y;
    this.pointer.inside = true;
    if (e.pointerType === 'touch') {
      if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.touches.size >= 2) {
        const pts = [...this.touches.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const factor = clamp(dist / this.pinch.dist, 0.5, 2);
        if (Math.abs(factor - 1) > 0.001) {
          const midClient = { clientX: (pts[0].x + pts[1].x) / 2, clientY: (pts[0].y + pts[1].y) / 2 };
          const mid = this.pointerPos(midClient);
          this.renderer.zoomAt(mid.x, mid.y, factor);
          this.pendingLandscapeZoom = false;
          this.pinch.dist = Math.max(1, dist);
        }
        return;
      }
      if (this.touchPan && this.touchPan.id === e.pointerId) {
        const dxc = e.clientX - this.touchPan.clientX;
        const dyc = e.clientY - this.touchPan.clientY;
        if (!this.touchPan.moved && Math.hypot(dxc, dyc) > 8) this.touchPan.moved = true;
        if (this.touchPan.moved) {
          this.renderer.cam.x = this.touchPan.camX - dxc / this.renderer.cam.zoom;
          this.renderer.cam.y = this.touchPan.camY - dyc / this.renderer.cam.zoom;
          this.renderer.clampCamera();
        }
      }
      return;
    }
    if (this.pan) {
      const dx = (e.clientX - this.pan.clientX) / this.renderer.cam.zoom;
      const dy = (e.clientY - this.pan.clientY) / this.renderer.cam.zoom;
      this.renderer.cam.x = this.pan.camX - dx;
      this.renderer.cam.y = this.pan.camY - dy;
      this.renderer.clampCamera();
      return;
    }
    if (this.drag) {
      this.drag.x1 = pos.x;
      this.drag.y1 = pos.y;
      if (!this.drag.active && Math.hypot(this.drag.x1 - this.drag.x0, this.drag.y1 - this.drag.y0) > 6) this.drag.active = true;
      if (this.drag.active) this.renderer.dragRect = { x0: this.drag.x0, y0: this.drag.y0, x1: this.drag.x1, y1: this.drag.y1 };
    }
    this.updateHover();
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerType === 'touch') {
      this.touches.delete(e.pointerId);
      if (this.pinch) {
        if (this.touches.size < 2) this.pinch = null;
        this.touchPan = null;
        return;
      }
      if (this.touchPan && this.touchPan.id === e.pointerId) {
        const tp = this.touchPan;
        this.touchPan = null;
        if (!tp.moved) {
          const pos = this.pointerPos(e);
          if (this.game.placingType || this.game.attackMoveTargeting || this.game.strikeTargeting) this.confirmAt(pos);
          else this.touchTapAt(pos);
        }
        return;
      }
      return;
    }
    if (e.button === 1 && this.pan) {
      this.pan = null;
      return;
    }
    if (e.button === 0 && this.drag) {
      const d = this.drag;
      this.drag = null;
      this.renderer.dragRect = null;
      const pos = this.pointerPos(e);
      if (d.active) this.boxSelect(d.x0, d.y0, pos.x, pos.y, d.shift || e.shiftKey);
      else this.leftClickAt(pos, d.shift);
    }
  }

  private cancelPointer(): void {
    this.drag = null;
    this.pan = null;
    this.renderer.dragRect = null;
    this.touchPan = null;
    this.pinch = null;
    this.touches.clear();
    this.lastTouchTap = null;
    this.lastClick = null;
  }

  /** Touch controls: tap to select, double-tap for all of that type on screen, then tap to command. */
  private touchTapAt(pos: { x: number; y: number }): void {
    if (!this.canControl()) return;
    const now = performance.now();
    const t = this.renderer.screenToTile(pos.x, pos.y);
    const ref = this.game.pickEntityAt(t.x, t.y);
    if (ref && ref.entity.team === this.game.localTeam) {
      const prev = this.lastTouchTap;
      if (
        ref.kind === 'unit' &&
        prev !== null &&
        prev.type === ref.entity.type &&
        now - prev.time < 350 &&
        Math.hypot(pos.x - prev.x, pos.y - prev.y) < 36
      ) {
        this.selectUnitsOfTypeOnScreen(ref.entity.type);
        this.lastTouchTap = null;
      } else {
        this.game.selectEntity(ref.kind, ref.id, false);
        this.lastTouchTap = ref.kind === 'unit' ? { time: now, x: pos.x, y: pos.y, type: ref.entity.type } : null;
      }
      this.audio.play('ack', 0.7);
      return;
    }
    this.lastTouchTap = null;
    const ownUnits = this.game.getSelectedUnits();
    if (!ownUnits.length && !ref && this.game.commandRally(t.x, t.y)) {
      this.audio.play('ack', 0.7);
      return;
    }
    if (ownUnits.length) {
      if (ref && this.game.isEntityVisible(ref.entity)) {
        this.game.commandAttack(ref.id);
      } else {
        this.game.commandMove(t.x, t.y);
      }
      return;
    }
    if (ref) {
      this.game.selectEntity(ref.kind, ref.id, false);
      this.audio.play('ack', 0.7);
    } else {
      this.game.clearSelection();
    }
  }

  /** Double-tap on touch: select every own unit of that type that is on screen. */
  private selectUnitsOfTypeOnScreen(type: UnitTypeId): void {
    const idList: number[] = [];
    for (const u of this.game.units) {
      if (u.dead || u.team !== this.game.localTeam || u.type !== type) continue;
      const p = this.renderer.tileToScreen(u.x, u.y);
      if (p.x >= -8 && p.x <= this.renderer.w + 8 && p.y >= -8 && p.y <= this.renderer.h + 8) idList.push(u.id);
    }
    if (!idList.length) return;
    this.game.clearSelection();
    for (const id of idList) this.game.selectedIds.add(id);
  }

  private updateHover(): void {
    if (!this.pointer.inside || !this.inGame) { this.renderer.hover = null; return; }
    const t = this.renderer.screenToTile(this.pointer.x, this.pointer.y);
    this.renderer.hover = { fx: t.x, fy: t.y, inside: true };
  }

  private confirmAt(pos: { x: number; y: number }): void {
    this.lastTouchTap = null;
    const t = this.renderer.screenToTile(pos.x, pos.y);
    if (this.game.placingType) {
      const cx = Math.floor(t.x);
      const cy = Math.floor(t.y);
      this.game.tryPlaceAt(cx, cy);
    } else if (this.game.strikeTargeting) {
      this.game.executeStrike(t.x, t.y);
    } else if (this.game.attackMoveTargeting) {
      this.game.executeAttackMove(t.x, t.y);
    }
    this.updateHover();
  }

  private leftClickAt(pos: { x: number; y: number }, shift: boolean): void {
    if (!this.canControl()) return;
    const t = this.renderer.screenToTile(pos.x, pos.y);
    const ref = this.game.pickEntityAt(t.x, t.y);
    const now = performance.now();
    if (ref) {
      const prev = this.lastClick;
      const ownUnit = ref.kind === 'unit' && ref.entity.team === this.game.localTeam;
      if (
        ownUnit &&
        !shift &&
        prev !== null &&
        prev.id === ref.id &&
        now - prev.time < 360 &&
        Math.hypot(pos.x - prev.x, pos.y - prev.y) < 8
      ) {
        // Double-click: select every own unit of that type on screen.
        this.selectUnitsOfTypeOnScreen(ref.entity.type);
        this.lastClick = null;
      } else {
        this.game.selectEntity(ref.kind, ref.id, shift);
        this.lastClick = ownUnit ? { time: now, x: pos.x, y: pos.y, id: ref.id } : null;
      }
      this.audio.play('ack', 0.7);
    } else {
      this.lastClick = null;
      if (!shift) this.game.clearSelection();
    }
  }

  private boxSelect(x0: number, y0: number, x1: number, y1: number, shift: boolean): void {
    if (!this.canControl()) return;
    const left = Math.min(x0, x1);
    const right = Math.max(x0, x1);
    const top = Math.min(y0, y1);
    const bottom = Math.max(y0, y1);
    const ids: number[] = [];
    for (const u of this.game.units) {
      if (u.dead || u.team !== this.game.localTeam) continue;
      const w = this.renderer.tileToScreen(u.x, u.y);
      if (w.x >= left && w.x <= right && w.y >= top - 12 && w.y <= bottom + 12) ids.push(u.id);
    }
    if (!shift) this.game.clearSelection();
    for (const id of ids) this.game.selectedIds.add(id);
    if (ids.length) this.audio.play('ack', 0.8);
  }

  private rightClickAt(pos: { x: number; y: number }): void {
    if (!this.inGame || this.paused || this.gameOver || this.ui.modalKind()) return;
    if (this.game.placingType || this.game.attackMoveTargeting || this.game.strikeTargeting) {
      this.game.cancelModes();
      this.audio.play('click');
      return;
    }
    const units = this.game.getSelectedUnits();
    const t = this.renderer.screenToTile(pos.x, pos.y);
    if (!units.length) {
      // No units selected: right-click sets a rally point for selected production structures.
      if (this.canControl() && this.game.commandRally(t.x, t.y)) this.audio.play('ack', 0.7);
      return;
    }
    const ref = this.game.pickEntityAt(t.x, t.y);
    if (ref && ref.entity.team !== this.game.localTeam && this.game.isEntityVisible(ref.entity)) {
      this.game.commandAttack(ref.id);
    } else {
      this.game.commandMove(t.x, t.y);
    }
  }

  private onWheel(e: WheelEvent): void {
    if (!this.canControl()) return;
    e.preventDefault();
    this.pendingLandscapeZoom = false;
    const pos = this.pointerPos(e);
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    this.renderer.zoomAt(pos.x, pos.y, factor);
  }

  private miniJump(e: PointerEvent): void {
    const rect = this.ui.miniCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const fx = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const fy = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    this.renderer.centerOnIso(fx * WORLD_W, fy * WORLD_H);
    this.miniTimer = 0.12;
  }

  // ---------------------------------------------------------------- keyboard

  /** Normalizes KeyboardEvent.code, with a fallback for browsers/tools that send only key. */
  private keyCode(e: KeyboardEvent): string {
    if (e.code) return e.code;
    const k = e.key;
    if (/^[a-zA-Z]$/.test(k)) return `Key${k.toUpperCase()}`;
    if (/^[0-9]$/.test(k)) return `Digit${k}`;
    if (k === ' ' || k === 'Spacebar') return 'Space';
    if (k === 'Esc') return 'Escape';
    return k;
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = this.keyCode(e);
    const modal = this.ui.modalKind();
    if (modal) {
      if (code === 'Escape' && (modal === 'manual' || modal === 'pause' || modal === 'netmenu' || modal === 'mp')) {
        this.closeModal();
        e.preventDefault();
      }
      return;
    }
    if (!this.inGame) return;
    if (this.gameOver) return;

    if (ARROWS.has(code)) {
      this.keys.add(code);
      e.preventDefault();
      return;
    }
    if (e.repeat) {
      if (code === 'Tab' || code === 'Space') e.preventDefault();
      return;
    }
    switch (code) {
      case 'Escape': {
        if (this.game.placingType || this.game.attackMoveTargeting || this.game.strikeTargeting) {
          this.game.cancelModes();
          this.audio.play('click');
        } else {
          this.openPause();
        }
        e.preventDefault();
        return;
      }
      case 'Tab': {
        e.preventDefault();
        if (this.paused) return;
        const order: TabId[] = ['base', 'infantry', 'vehicle'];
        const next = order[(order.indexOf(this.ui.activeTab) + 1) % order.length];
        this.ui.setTab(next);
        this.audio.play('click');
        return;
      }
      case 'Space': {
        e.preventDefault();
        if (!this.paused) this.jumpToAlert();
        return;
      }
      default: break;
    }
    if (this.paused) return;
    if (code.startsWith('Digit') || code.startsWith('Numpad')) {
      const n = Number(code.slice(-1));
      if (n >= 1 && n <= 9) {
        const items = this.ui.cardItems();
        if (n <= items.length) {
          this.handleCardClick(items[n - 1]);
          e.preventDefault();
        }
        return;
      }
    }
    switch (code) {
      case 'KeyA': if (this.game.enterAttackMove()) this.audio.play('click'); break;
      case 'KeyS': this.game.commandStop(); break;
      case 'KeyH': this.game.commandHarvest(); break;
      case 'KeyF': this.toggleStrike(); break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- sound + camera helpers

  private drainSfx(): void {
    const events = this.game.drainSfx();
    if (!events.length) return;
    if (this.netActive && this.game.netMode === 'host') {
      // Forward the host's sound events to the guest; each side plays its own result sting.
      for (const ev of events) {
        if (ev.name !== 'victory' && ev.name !== 'defeat') this.netSfx.push(ev);
      }
    }
    const center = isoToTile(this.renderer.cam.x, this.renderer.cam.y);
    for (const ev of events) {
      let vol = 1;
      let dist = 0;
      if (ev.x != null && ev.y != null) {
        dist = Math.hypot(ev.x - center.x, ev.y - center.y);
        if (dist > 30) continue;
        vol = clamp(1 - dist / 25, 0.14, 1);
      }
      this.audio.play(ev.name, vol);
      if (ev.x != null && ev.y != null) {
        const shake = SHAKE_BY_SFX[ev.name];
        if (shake) {
          const strength = shake * Math.max(0, 1 - dist / 16);
          if (strength > 0.2) this.renderer.addShake(strength);
        }
      }
    }
  }

  /** Start the battle view: closer on desktop, wider on a portrait phone so all starting units show. */
  private frameBattle(host: boolean): void {
    this.renderer.resize();
    const narrowPortrait = window.innerWidth <= 780 && window.innerHeight > window.innerWidth;
    this.pendingLandscapeZoom = narrowPortrait;
    this.renderer.cam.zoom = narrowPortrait ? 0.65 : window.innerWidth < 900 ? 0.92 : 1.06;
    if (host) this.renderer.centerOnTile(narrowPortrait ? 14.8 : 16.5, 38.2);
    else this.renderer.centerOnTile(narrowPortrait ? 34.8 : 36.5, 14.8);
  }

  /** After rotation or fullscreen changes: keep the canvas sharp and reframe a phone that turned sideways. */
  private handleViewportChange(): void {
    this.renderer.resize();
    if (this.pendingLandscapeZoom && this.inGame && window.innerWidth > window.innerHeight) {
      this.pendingLandscapeZoom = false;
      this.renderer.cam.zoom = window.innerWidth < 900 ? 0.92 : 1.06;
      this.renderer.clampCamera();
    }
  }

  /** True on phones, tablets and touch laptops. */
  private isCoarse(): boolean {
    return (navigator.maxTouchPoints ?? 0) > 0 || window.matchMedia('(pointer: coarse)').matches;
  }

  /** Small touch screens: ask for fullscreen landscape. Fails quietly when the browser blocks it. Returns true when the page is in fullscreen. */
  private async tryMobileLandscape(forceLock = false): Promise<boolean> {
    if (!this.isCoarse() || Math.min(window.innerWidth, window.innerHeight) > 900) return false;
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      const so = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
      if (so && typeof so.lock === 'function' && (forceLock || window.innerHeight > window.innerWidth)) {
        try { await so.lock('landscape'); } catch { /* browser does not allow orientation lock */ }
      }
      this.handleViewportChange();
    } catch { /* fullscreen blocked or unsupported; the touch layout still works */ }
    return !!document.fullscreenElement;
  }

  /** HUD fullscreen button: phones retry fullscreen and the landscape lock; PC and Steam Deck toggle fullscreen. Tells the player when the browser blocks it. */
  private async retryFullscreen(): Promise<void> {
    if (this.fullscreenBusy) return;
    this.fullscreenBusy = true;
    try {
      if (this.isCoarse() && Math.min(window.innerWidth, window.innerHeight) <= 900) {
        if (await this.tryMobileLandscape(true)) this.audio.play('click');
        else this.game.addAlert('Fullscreen is blocked in this browser. Turn the device sideways for the wide view.', 'warn');
        return;
      }
      if (document.fullscreenElement) {
        try { await document.exitFullscreen(); } catch { /* ignore */ }
        this.audio.play('click');
        return;
      }
      try {
        if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
          this.handleViewportChange();
          this.audio.play('click');
          return;
        }
      } catch { /* fall through to the message */ }
      this.game.addAlert('Fullscreen is blocked in this browser. Press F11 to go fullscreen.', 'warn');
    } finally {
      this.fullscreenBusy = false;
    }
  }

  /** Back to the menu on phones: let the screen rotate freely again and leave fullscreen. */
  private leaveMobileLandscape(): void {
    try {
      const so = screen.orientation as (ScreenOrientation & { unlock?: () => void }) | undefined;
      if (so && typeof so.unlock === 'function') so.unlock();
    } catch { /* not supported */ }
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => { /* ignore */ });
    }
  }

  private snapAttractCamera(): void {
    const t = this.attract;
    const vw = window.innerWidth;
    const zoom = vw < 760 ? 0.9 : vw < 1120 ? 1.0 : 1.1;
    this.renderer.cam.zoom = zoom;
    this.renderer.cam.x = 950 + Math.sin(t * 0.06) * 80;
    this.renderer.cam.y = 1000 + Math.sin(t * 0.085) * 34;
    this.renderer.clampCamera();
  }

  private updateCameraKeys(dt: number): void {
    if (!this.canControl() || !this.keys.size) return;
    const sp = (620 * dt) / this.renderer.cam.zoom;
    if (this.keys.has('ArrowLeft')) this.renderer.cam.x -= sp;
    if (this.keys.has('ArrowRight')) this.renderer.cam.x += sp;
    if (this.keys.has('ArrowUp')) this.renderer.cam.y -= sp;
    if (this.keys.has('ArrowDown')) this.renderer.cam.y += sp;
    this.renderer.clampCamera();
  }

  private handleResult(): void {
    if ((this.game.mode === 'won' || this.game.mode === 'lost') && !this.gameOver) {
      this.gameOver = true;
      this.resultShown = false;
      this.resultRevealAt = performance.now() + 1100;
      this.paused = false;
      this.game.cancelModes();
      this.cancelPointer();
      this.keys.clear();
      this.audio.play(this.game.mode === 'won' ? 'victory' : 'defeat');
    }
    if (this.gameOver && !this.resultShown && performance.now() >= this.resultRevealAt) {
      this.resultShown = true;
      const win = this.game.mode === 'won';
      this.ui.openModal(win ? 'win' : 'lose', this.game, win ? 'win' : 'lose');
    }
  }

  // ---------------------------------------------------------------- main loop

  private loop = (now: number): void => {
    const dt = this.lastFrame ? Math.min(0.05, (now - this.lastFrame) / 1000) : 0.016;
    this.lastFrame = now;

    if (!this.inGame) {
      this.attract += dt;
      this.snapAttractCamera();
      this.renderer.hover = null;
      this.game.tick(dt);
      this.renderer.render(dt);
    } else {
      this.updateCameraKeys(dt);
      if (!this.paused) {
        this.updateHover();
        const hostOnline = this.netActive && this.game.netMode === 'host';
        // The host's simulation runs on its own timer (hostNetStep) so it survives a hidden tab.
        if (!hostOnline) {
          this.game.tick(dt);
          this.drainSfx();
          this.handleResult();
        }
      }
      this.renderer.render(dt);
      this.miniTimer -= dt;
      if (this.miniTimer <= 0) {
        this.miniTimer = 0.11;
        this.renderer.renderMinimap();
      }
      const cell = this.renderer.hoverCell();
      const validCell = cell && cell.cx >= 0 && cell.cy >= 0 && cell.cx < MAP_W && cell.cy < MAP_H ? cell : null;
      this.ui.update(this.game, validCell);
    }
    requestAnimationFrame(this.loop);
  };
}
