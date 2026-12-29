// DOM user interface: HUD, sidebar catalog, minimap frame, selection panel and modals.

import {
  UNITS, BUILDINGS, VISIBLE_BUILDINGS, INFANTRY_TYPES, VEHICLE_TYPES, DIFFICULTIES, STRIKE,
  type UnitTypeId, type BuildingTypeId, type DifficultyId, type UnitDef, type BuildingDef, type UnitCategory,
} from './game/data';
import { icon } from './icons';
import { shellHTML, controlsGridHTML } from './template';
import type { Game, EntityRef, Alert, Unit, Building } from './game/engine';

export type TabId = 'base' | 'infantry' | 'vehicle';
export type ModalKind = 'manual' | 'pause' | 'win' | 'lose' | 'mp' | 'netmenu' | 'notice';
export interface NoticeData { eyebrow?: string; title: string; body: string; }

const FACTION_LABEL = { player: 'Vanguard Initiative', enemy: 'Crimson Dominion' } as const;

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

interface CardRef {
  el: HTMLButtonElement;
  type: string;
  progressEl: HTMLElement;
  queueEl: HTMLElement;
  title: string;
}

const ALERT_ICON: Record<Alert['tone'], string> = { info: 'attack', good: 'check', warn: 'warning', bad: 'warning' };

export class UI {
  root: HTMLElement;
  activeTab: TabId = 'base';
  cards: CardRef[] = [];
  private alertEls = new Map<number, HTMLElement>();
  private lastBay = '';
  private lastBanner = '';
  private lastSelSig = '';
  private lastPortrait = '';
  private lastHubHtml = '';
  private lastCardTitle = new Map<string, string>();
  private lastCardState = new Map<string, string>();
  private lastCredits = '';
  private lastPowerText = '';
  private lastPowerFill = '';
  private lastPowerLow: boolean | null = null;
  private lastTimer = '';
  private lastStrikeSig = '';
  private lastDomLabel = '';
  private lastDomText = '';
  private lastDomFill = '';
  private lastObjCount = '';
  private lastObjFill = '';
  private lastObjEyebrow = '';
  private lastObjTitle = '';
  private lastSelHpSig = '';
  private lastSelStats = '';
  private lastMiniCoords = '';

  // Shell elements.
  canvas: HTMLCanvasElement;
  miniCanvas: HTMLCanvasElement;
  menu: HTMLElement;
  hud: HTMLElement;
  credits: HTMLElement;
  powerStat: HTMLElement;
  powerText: HTMLElement;
  powerFill: HTMLElement;
  dominionLabel: HTMLElement;
  dominionText: HTMLElement;
  dominionFill: HTMLElement;
  netChip: HTMLElement;
  netBanner: HTMLElement;
  brandSub: HTMLElement;
  objEyebrow: HTMLElement;
  objTitle: HTMLElement;
  timer: HTMLElement;
  btnStrike: HTMLButtonElement;
  strikeLabel: HTMLElement;
  btnSound: HTMLButtonElement;
  btnFullscreen: HTMLButtonElement;
  btnMenu: HTMLButtonElement;
  btnMp: HTMLButtonElement;
  mpUnavailable: HTMLElement;
  objCount: HTMLElement;
  objFill: HTMLElement;
  objHub: HTMLElement;
  alertsEl: HTMLElement;
  modeBanner: HTMLElement;
  cardsEl: HTMLElement;
  bayStatus: HTMLElement;
  miniCoords: HTMLElement;
  selEmpty: HTMLElement;
  selContent: HTMLElement;
  selPortrait: HTMLElement;
  selName: HTMLElement;
  selRole: HTMLElement;
  selTag: HTMLElement;
  selHpFill: HTMLElement;
  selHpText: HTMLElement;
  selStats: HTMLElement;
  selActions: HTMLElement;
  actionBtns: Record<string, HTMLButtonElement> = {};
  modalRoot: HTMLElement;
  modalCard: HTMLElement;
  modalBackdrop: HTMLElement;
  diffTagline: HTMLElement;
  diffDetail: HTMLElement;
  diffOptions: HTMLElement;
  menuClock: HTMLElement;
  tabs: HTMLButtonElement[];

  constructor(root: HTMLElement) {
    this.root = root;
    root.innerHTML = shellHTML();
    const q = <T extends HTMLElement>(sel: string): T => {
      const el = root.querySelector(sel);
      if (!el) throw new Error(`Missing UI element: ${sel}`);
      return el as T;
    };
    this.canvas = q<HTMLCanvasElement>('#game-canvas');
    this.miniCanvas = q<HTMLCanvasElement>('#minimap');
    this.menu = q('#menu');
    this.hud = q('#hud');
    this.credits = q('#credits');
    this.powerStat = q('#power-stat');
    this.powerText = q('#power-text');
    this.powerFill = q('#power-fill');
    this.dominionLabel = q('#dominion-label');
    this.dominionText = q('#dominion-text');
    this.dominionFill = q('#dominion-fill');
    this.netChip = q('#net-chip');
    this.netBanner = q('#net-banner');
    this.brandSub = q('#brand-sub');
    this.objEyebrow = q('#obj-eyebrow');
    this.objTitle = q('#obj-title');
    this.timer = q('#timer');
    this.btnStrike = q<HTMLButtonElement>('#btn-strike');
    this.strikeLabel = q('#strike-label');
    this.btnSound = q<HTMLButtonElement>('#btn-sound');
    this.btnFullscreen = q<HTMLButtonElement>('#btn-fullscreen');
    this.btnMenu = q<HTMLButtonElement>('#btn-menu');
    this.btnMp = q<HTMLButtonElement>('#btn-mp');
    this.mpUnavailable = q('#mp-unavailable');
    this.objCount = q('#obj-count');
    this.objFill = q('#obj-fill');
    this.objHub = q('#obj-hub');
    this.alertsEl = q('#alerts');
    this.modeBanner = q('#mode-banner');
    this.cardsEl = q('#cards');
    this.bayStatus = q('#bay-status');
    this.miniCoords = q('#mini-coords');
    this.selEmpty = q('#sel-empty');
    this.selContent = q('#sel-content');
    this.selPortrait = q('#sel-portrait');
    this.selName = q('#sel-name');
    this.selRole = q('#sel-role');
    this.selTag = q('#sel-tag');
    this.selHpFill = q('#sel-hp-fill');
    this.selHpText = q('#sel-hp-text');
    this.selStats = q('#sel-stats');
    this.selActions = q('#sel-actions');
    root.querySelectorAll<HTMLButtonElement>('#sel-actions .action-btn').forEach((b) => {
      this.actionBtns[b.dataset.action ?? ''] = b;
    });
    this.modalRoot = q('#modal-root');
    this.modalCard = q('#modal-card');
    this.modalBackdrop = q('#modal-backdrop');
    this.diffTagline = q('#diff-tagline');
    this.diffDetail = q('#diff-detail');
    this.diffOptions = q('#diff-options');
    this.menuClock = q('#menu-clock');
    this.tabs = [...root.querySelectorAll<HTMLButtonElement>('.tab')];
    this.renderCards();
    this.setMenuClock();
    this.bindShellControls();
  }

  /** Objectives collapse, phone build drawer and minimap enlarge controls. */
  private bindShellControls(): void {
    const narrow = window.matchMedia('(max-width: 1100px)').matches;
    this.root.querySelector<HTMLButtonElement>('#obj-toggle')?.addEventListener('click', () => {
      const obj = this.root.querySelector<HTMLElement>('#objectives');
      const btn = this.root.querySelector<HTMLButtonElement>('#obj-toggle');
      if (!obj || !btn) return;
      const open = obj.classList.toggle('is-collapsed') === false;
      btn.setAttribute('aria-expanded', String(open));
    });
    if (narrow) {
      this.root.querySelector<HTMLElement>('#objectives')?.classList.add('is-collapsed');
      this.root.querySelector<HTMLButtonElement>('#obj-toggle')?.setAttribute('aria-expanded', 'false');
    }
    const sidebar = this.root.querySelector<HTMLElement>('#sidebar');
    const handle = this.root.querySelector<HTMLButtonElement>('#drawer-handle');
    handle?.addEventListener('click', () => {
      if (!sidebar || !handle) return;
      const open = sidebar.classList.toggle('drawer-open');
      this.hud.classList.toggle('drawer-open', open);
      handle.setAttribute('aria-expanded', String(open));
    });
    const mini = this.root.querySelector<HTMLElement>('#minimap-frame');
    const wrap = this.root.querySelector<HTMLElement>('.mini-wrap');
    if (mini && wrap) {
      const canGrow = () => window.matchMedia('(max-width: 780px), (max-height: 520px) and (orientation: landscape)').matches;
      const toggle = () => { if (canGrow()) wrap.classList.toggle('is-open'); };
      mini.addEventListener('dblclick', toggle);
      mini.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      // On phones a quick tap enlarges the minimap; a drag still pans it.
      let downAt: { x: number; y: number; t: number } | null = null;
      mini.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
      mini.addEventListener('pointerup', (e) => {
        if (!downAt || !canGrow()) return;
        const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
        if (moved < 6 && performance.now() - downAt.t < 350) toggle();
        downAt = null;
      }, true);
    }
  }

  setMenuClock(): void {
    const update = () => {
      const d = new Date();
      this.menuClock.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    update();
    window.setInterval(update, 15000);
  }

  // ---------------------------------------------------------------- screens

  /** Disables the online 1v1 button and shows a short note when the room server is absent. */
  setOnlineAvailable(available: boolean): void {
    this.btnMp.disabled = !available;
    this.btnMp.title = available ? '' : 'Online 1v1 is not available on this site';
    this.mpUnavailable.classList.toggle('hidden', available);
  }

  setInGame(inGame: boolean): void {
    this.root.classList.toggle('in-game', inGame);
    this.menu.classList.toggle('hidden', inGame);
    this.hud.classList.toggle('hidden', !inGame);
    this.hud.setAttribute('aria-hidden', String(!inGame));
  }

  // ---------------------------------------------------------------- menu

  setDifficulty(id: DifficultyId): void {
    const d = DIFFICULTIES[id];
    this.diffOptions.querySelectorAll<HTMLButtonElement>('.diff-option').forEach((b) => {
      const on = b.dataset.diff === id;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    });
    this.diffTagline.textContent = `${d.name} · ${d.tagline}`;
    this.diffDetail.textContent = d.detail;
  }

  updateNetChip(text: string | null, tone: 'host' | 'guest' | 'off' = 'off'): void {
    if (!text) {
      this.netChip.className = 'net-chip hidden';
      this.netChip.textContent = '';
      return;
    }
    this.netChip.className = `net-chip ${tone}`;
    this.netChip.textContent = text;
  }

  /** Shows a link-status banner above the battlefield; null hides it. */
  updateNetBanner(text: string | null, tone: 'warn' | 'err' = 'warn'): void {
    this.netBanner.textContent = text ?? '';
    this.netBanner.dataset.tone = tone;
    this.netBanner.classList.toggle('hidden', !text);
    const modeShowing = !this.modeBanner.classList.contains('hidden');
    this.hud.classList.toggle('has-banner', !!text || modeShowing);
  }

  /** Updates the rematch request line and button in an online result dialog. */
  setRematchStatus(text: string, tone: 'info' | 'ok' | 'warn' = 'info', disableButton = false): void {
    const el = this.modalCard.querySelector<HTMLElement>('.mp-rematch-status');
    if (el) {
      el.textContent = text;
      el.dataset.tone = tone;
      el.classList.toggle('hidden', !text);
    }
    const btn = this.modalCard.querySelector<HTMLButtonElement>('[data-modal="rematch"]');
    if (btn) btn.disabled = disableButton;
  }

  updateSound(enabled: boolean): void {
    this.btnSound.innerHTML = icon(enabled ? 'sound' : 'mute');
    this.btnSound.classList.toggle('is-muted', !enabled);
    this.btnSound.setAttribute('aria-pressed', String(enabled));
    const modalSound = this.modalCard.querySelector<HTMLElement>('#modal-sound-label');
    if (modalSound) modalSound.textContent = enabled ? 'SOUND: ON' : 'SOUND: OFF';
  }

  // ---------------------------------------------------------------- cards

  setTab(tab: TabId): void {
    this.activeTab = tab;
    this.tabs.forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
    this.renderCards();
  }

  cardItems(): string[] {
    if (this.activeTab === 'base') return [...VISIBLE_BUILDINGS];
    if (this.activeTab === 'infantry') return [...INFANTRY_TYPES];
    return [...VEHICLE_TYPES];
  }

  renderCards(): void {
    const items = this.cardItems();
    this.cards = [];
    this.lastCardTitle.clear();
    this.lastCardState.clear();
    this.cardsEl.innerHTML = items
      .map((type, i) => {
        const def: UnitDef | BuildingDef = this.activeTab === 'base' ? BUILDINGS[type as BuildingTypeId] : UNITS[type as UnitTypeId];
        return `<button type="button" class="card" data-type="${type}" title="">
          <span class="card-icon">${icon(def.icon)}</span>
          <span class="card-body">
            <strong class="card-name">${def.name}</strong>
            <span class="card-role">${def.role}</span>
            <span class="card-cost"><i class="gem">${icon('crystal')}</i><b>${def.cost}</b></span>
          </span>
          <span class="card-key">${i + 1}</span>
          <span class="card-lock">${icon('lock')}</span>
          <span class="card-queue"></span>
          <span class="card-progress"><i></i></span>
        </button>`;
      })
      .join('');
    this.cardsEl.querySelectorAll<HTMLButtonElement>('.card').forEach((el) => {
      this.cards.push({
        el,
        type: el.dataset.type ?? '',
        progressEl: el.querySelector<HTMLElement>('.card-progress i')!,
        queueEl: el.querySelector<HTMLElement>('.card-queue')!,
        title: '',
      });
    });
  }

  // ---------------------------------------------------------------- per-frame HUD update

  update(game: Game, hover: { cx: number; cy: number } | null): void {
    this.updateTopbar(game);
    this.updateObjectives(game);
    this.updateCards(game);
    this.updateBay(game);
    this.updateBanner(game);
    this.updateAlerts(game);
    this.updateSelection(game);
    const coords = hover ? `GRID ${hover.cx} · ${hover.cy}` : 'SECTOR 07 // LIVE';
    if (coords !== this.lastMiniCoords) {
      this.lastMiniCoords = coords;
      this.miniCoords.textContent = coords;
    }
  }

  private updateTopbar(game: Game): void {
    const team = game.localTeam;
    const creditsTxt = Math.floor(game.credits[team]).toLocaleString('en-US');
    if (creditsTxt !== this.lastCredits) {
      this.lastCredits = creditsTxt;
      this.credits.textContent = creditsTxt;
    }
    const pw = game.power[team];
    const pTxt = `${pw.used} / ${pw.produced}`;
    if (pTxt !== this.lastPowerText) {
      this.lastPowerText = pTxt;
      this.powerText.textContent = pTxt;
    }
    const load = pw.produced > 0 ? (pw.used / pw.produced) * 100 : 100;
    const fill = `${Math.min(100, load).toFixed(0)}%`;
    if (fill !== this.lastPowerFill) {
      this.lastPowerFill = fill;
      this.powerFill.style.width = fill;
    }
    if (pw.low !== this.lastPowerLow) {
      this.lastPowerLow = pw.low;
      this.powerStat.classList.toggle('is-low', pw.low);
      this.powerStat.title = pw.low ? 'LOW POWER — production slowed. Build a Fusion Plant.' : 'Power grid is stable.';
    }
    const tTxt = formatTime(game.time);
    if (tTxt !== this.lastTimer) {
      this.lastTimer = tTxt;
      this.timer.textContent = tTxt;
    }

    const info = game.strikeInfo();
    const strikeSig = `${game.strikeTargeting ? 1 : 0}|${info.unlocked ? 1 : 0}|${info.cooldown > 0 ? 1 : 0}`;
    if (strikeSig !== this.lastStrikeSig) {
      this.lastStrikeSig = strikeSig;
      this.btnStrike.classList.toggle('is-active', game.strikeTargeting);
      this.btnStrike.classList.toggle('is-locked', !info.unlocked);
      this.btnStrike.classList.toggle('is-cooling', info.unlocked && info.cooldown > 0);
      this.btnStrike.disabled = !info.unlocked || info.cooldown > 0;
    }
    if (info.unlocked && info.cooldown > 0) {
      const pct = Math.max(0, Math.min(1, 1 - info.cooldown / 70));
      this.btnStrike.style.setProperty('--cool', pct.toFixed(3));
    } else if (info.unlocked) {
      this.btnStrike.style.setProperty('--cool', '0');
    }
    let label = 'ORBITAL STRIKE';
    if (!info.unlocked) label = 'STRIKE OFFLINE';
    else if (info.cooldown > 0) label = `STRIKE ${formatTime(info.cooldown)}`;
    else if (game.strikeTargeting) label = 'SELECT TARGET';
    if (this.strikeLabel.textContent !== label) this.strikeLabel.textContent = label;
    const title = !info.unlocked ? 'Orbital Strike — requires a Radar Uplink' : info.cooldown > 0 ? `Orbital Strike recharging (${Math.ceil(info.cooldown)}s)` : 'Orbital Strike [F] — devastates an area';
    if (this.btnStrike.title !== title) this.btnStrike.title = title;
  }

  private updateObjectives(game: Game): void {
    const remaining = game.remainingEnemyBuildings();
    const total = Math.max(1, game.enemyInitialBuildings);
    const destroyed = total - remaining;
    const foe = FACTION_LABEL[game.foeTeam];
    const own = FACTION_LABEL[game.localTeam];
    const online = game.netMode !== 'local';
    const domLabel = `${foe.split(' ')[0].toUpperCase()} FORCES`;
    if (domLabel !== this.lastDomLabel) { this.lastDomLabel = domLabel; this.dominionLabel.textContent = domLabel; }
    const domText = `${remaining} TARGET${remaining === 1 ? '' : 'S'}`;
    if (domText !== this.lastDomText) { this.lastDomText = domText; this.dominionText.textContent = domText; }
    const domFill = `${Math.max(0, Math.min(100, (remaining / total) * 100)).toFixed(0)}%`;
    if (domFill !== this.lastDomFill) { this.lastDomFill = domFill; this.dominionFill.style.width = domFill; }
    const objCount = `${remaining} structure${remaining === 1 ? '' : 's'} remaining`;
    if (objCount !== this.lastObjCount) { this.lastObjCount = objCount; this.objCount.textContent = objCount; }
    const objFill = `${Math.max(0, Math.min(100, (destroyed / total) * 100)).toFixed(0)}%`;
    if (objFill !== this.lastObjFill) { this.lastObjFill = objFill; this.objFill.style.width = objFill; }
    const eyebrow = online ? 'ONLINE 1v1 // SKIRMISH' : 'OPERATION IRON VEIL';
    if (eyebrow !== this.lastObjEyebrow) { this.lastObjEyebrow = eyebrow; this.objEyebrow.textContent = eyebrow; }
    const objTitle = `Destroy the ${foe}`;
    if (objTitle !== this.lastObjTitle) { this.lastObjTitle = objTitle; this.objTitle.textContent = objTitle; }
    const sub = online ? `${own} Tactical Net // Online 1v1` : 'Vanguard Tactical Net // Sector 07';
    if (this.brandSub.textContent !== sub) this.brandSub.textContent = sub;
    const hubAlive = !!game.getPlayerHub();
    const html = hubAlive
      ? `<span class="dot"></span><span>Protect ${own} Command Hub</span>`
      : `<span class="dot"></span><span>Command Hub destroyed</span>`;
    if (html !== this.lastHubHtml) {
      this.lastHubHtml = html;
      this.objHub.innerHTML = html;
      this.objHub.classList.toggle('is-lost', !hubAlive);
    }
  }

  private updateCards(game: Game): void {
    for (let i = 0; i < this.cards.length; i++) {
      const c = this.cards[i];
      let locked = false;
      let poor = false;
      let active = false;
      let placing = false;
      let progress = 0;
      let count = 0;
      let title = '';
      if (this.activeTab === 'base') {
        const def = BUILDINGS[c.type as BuildingTypeId];
        const inc = game.getIncompleteBuilding(game.localTeam);
        const reason = game.buildingLockReason(c.type as BuildingTypeId);
        active = !!inc && inc.type === c.type;
        placing = game.placingType === c.type;
        poor = game.credits[game.localTeam] < def.cost;
        locked = !!reason && !active && (reason.startsWith('Requires') || reason.startsWith('Construction bay busy'));
        if (active && inc) progress = inc.buildProgress;
      } else {
        const def = UNITS[c.type as UnitTypeId];
        const reason = game.unitLockReason(c.type as UnitTypeId);
        poor = game.credits[game.localTeam] < def.cost;
        locked = !!reason && (reason.startsWith('Requires') || reason.startsWith('Production queue full'));
        const q = game.queues[def.category];
        const first = q[0];
        active = !!first && first.type === c.type;
        count = q.filter((it) => it.type === c.type).length;
        if (active && first) progress = 1 - first.remaining / first.total;
      }
      const pct = Math.round(Math.max(0, Math.min(1, progress)) * 1000) / 10;
      const stateKey = c.type + this.activeTab;
      const state = `${locked ? 1 : 0}|${poor && !locked ? 1 : 0}|${active ? 1 : 0}|${placing ? 1 : 0}|${pct}|${count}`;
      if (state !== this.lastCardState.get(stateKey)) {
        if (this.lastCardState.get(stateKey) === undefined) {
          c.el.setAttribute('aria-label', `${(BUILDINGS[c.type as BuildingTypeId] ?? UNITS[c.type as UnitTypeId]).name} — hotkey ${i + 1}`);
        }
        this.lastCardState.set(stateKey, state);
        c.el.classList.toggle('is-locked', locked);
        c.el.classList.toggle('is-poor', poor && !locked);
        c.el.classList.toggle('is-active', active);
        c.el.classList.toggle('is-placing', placing);
        c.progressEl.style.width = `${pct}%`;
        c.queueEl.textContent = count > 1 ? String(count) : '';
      }
      title = `${(BUILDINGS[c.type as BuildingTypeId] ?? UNITS[c.type as UnitTypeId]).name} — ${(BUILDINGS[c.type as BuildingTypeId] ?? UNITS[c.type as UnitTypeId]).blurb}`;
      if (locked) title += ` [LOCKED: ${this.activeTab === 'base' ? game.buildingLockReason(c.type as BuildingTypeId) : game.unitLockReason(c.type as UnitTypeId)}]`;
      else if (poor) title += ' [INSUFFICIENT AETHERIUM]';
      if (this.lastCardTitle.get(c.type + this.activeTab) !== title) {
        this.lastCardTitle.set(c.type + this.activeTab, title);
        c.el.title = title;
      }
    }
  }

  private updateBay(game: Game): void {
    let html = '';
    const inc = game.getIncompleteBuilding(game.localTeam);
    if (inc) {
      const def = BUILDINGS[inc.type];
      const pct = Math.floor(inc.buildProgress * 100);
      html = `<div class="bay-row"><span class="bay-tag amber">CONSTRUCTING</span><strong class="bay-name">${def.name}</strong><span class="bay-pct">${pct}%</span></div><div class="bay-bar"><i style="width:${pct}%"></i></div>`;
    } else {
      const entries: { it: (typeof game.queues)[UnitCategory][number] | undefined; cat: string }[] = [
        { it: game.queues.infantry[0], cat: 'INFANTRY' },
        { it: game.queues.vehicle[0], cat: 'ARMOR' },
      ];
      const live = entries.filter((e) => !!e.it);
      if (!live.length) {
        html = `<div class="bay-row"><span class="bay-tag">BAY STANDBY</span><span class="bay-idle">Select a card or press 1–7 to build</span></div>`;
      } else {
        html = live
          .map(({ it, cat }) => {
            const def = UNITS[it!.type];
            const pct = Math.floor(Math.max(0, Math.min(1, 1 - it!.remaining / it!.total)) * 100);
            const ok = game.hasBuilding(game.localTeam, game.unitProducer(it!.type), true);
            return `<div class="bay-unit"><span class="bay-tag ${ok ? '' : 'amber'}">${ok ? cat : 'PAUSED'}</span><span class="bay-name">${def.name}</span><span class="bay-pct">${pct}%</span></div>`;
          })
          .join('');
      }
    }
    if (html !== this.lastBay) {
      this.lastBay = html;
      this.bayStatus.innerHTML = html;
    }
  }

  private updateBanner(game: Game): void {
    let html = '';
    if (game.placingType) {
      const def = BUILDINGS[game.placingType];
      html = `<span class="mode-ico">${icon(def.icon)}</span><strong>PLACE ${def.name.toUpperCase()}</strong><span class="mode-hint"><kbd>LMB</kbd> CONFIRM <kbd>RMB</kbd> CANCEL</span>`;
    } else if (game.attackMoveTargeting) {
      html = `<span class="mode-ico">${icon('attack')}</span><strong>ATTACK-MOVE</strong><span class="mode-hint">SELECT DESTINATION <kbd>RMB</kbd> CANCEL</span>`;
    } else if (game.strikeTargeting) {
      html = `<span class="mode-ico">${icon('strike')}</span><strong>ORBITAL STRIKE</strong><span class="mode-hint">SELECT TARGET VECTOR <kbd>LMB</kbd> CONFIRM <kbd>RMB</kbd> CANCEL</span>`;
    }
    if (html !== this.lastBanner) {
      this.lastBanner = html;
      this.modeBanner.innerHTML = html;
      this.modeBanner.classList.toggle('hidden', !html);
      this.hud.classList.toggle('has-banner', !!html || !this.netBanner.classList.contains('hidden'));
    }
  }

  private updateAlerts(game: Game): void {
    const alive = new Set<number>();
    for (const a of game.alerts) {
      alive.add(a.id);
      let el = this.alertEls.get(a.id);
      if (!el) {
        el = document.createElement('div');
        el.className = `alert alert-${a.tone}`;
        el.innerHTML = `<span class="alert-ico">${icon(ALERT_ICON[a.tone])}</span><span class="alert-text">${a.text}</span>`;
        this.alertsEl.appendChild(el);
        this.alertEls.set(a.id, el);
      }
      el.style.opacity = String(Math.max(0, Math.min(1, a.remaining / 0.65)));
    }
    for (const [id, el] of [...this.alertEls]) {
      if (!alive.has(id)) {
        el.remove();
        this.alertEls.delete(id);
      }
    }
  }

  // ---------------------------------------------------------------- selection panel

  private setActionVisibility(attack: boolean, stop: boolean, harvest: boolean): void {
    this.actionBtns.attack.classList.toggle('hidden', !attack);
    this.actionBtns.stop.classList.toggle('hidden', !stop);
    this.actionBtns.harvest.classList.toggle('hidden', !harvest);
  }

  private updateSelection(game: Game): void {
    const refs = [...game.selectedIds]
      .map((id) => game.findEntity(id))
      .filter((r): r is EntityRef => r !== null);
    if (!refs.length) {
      this.selEmpty.classList.remove('hidden');
      this.selContent.classList.add('hidden');
      this.lastSelSig = '';
      return;
    }
    this.selEmpty.classList.add('hidden');
    this.selContent.classList.remove('hidden');

    const ownUnits = refs.filter((r): r is { kind: 'unit'; id: number; entity: import('./game/engine').Unit } => r.kind === 'unit' && r.entity.team === game.localTeam);
    const single = refs.length === 1 ? refs[0] : null;

    let sig = '';
    let iconKey = 'attack';
    let name = '';
    let role = '';
    let tag = 'VANGUARD';
    let enemy = false;
    let hp = 0;
    let maxHp = 1;
    let stats: [string, string][] = [];
    let attack = false;
    let stop = false;
    let harvest = false;
    let showActions = true;

    if (single) {
      if (single.kind === 'unit') {
        const u = single.entity as Unit;
        const def = UNITS[u.type];
        enemy = u.team !== game.localTeam;
        hp = u.hp;
        maxHp = u.maxHp;
        sig = `unit|${u.id}|${u.type}|${u.team}`;
        iconKey = def.icon;
        name = def.name.toUpperCase();
        role = def.role;
        tag = FACTION_LABEL[u.team].toUpperCase();
        if (def.cargo) {
          stats = [['CARGO', `${Math.floor(u.cargo)} / ${def.cargo}`], ['SPEED', `${def.speed.toFixed(1)} t/s`], ['SIGHT', `${def.sight.toFixed(1)} tiles`]];
        } else {
          stats = [['DAMAGE', `${def.damage}`], ['RANGE', `${def.range.toFixed(1)} tiles`], ['SPEED', `${def.speed.toFixed(1)} t/s`]];
        }
        if (!enemy) {
          attack = u.type !== 'harvester';
          stop = true;
          harvest = u.type === 'harvester';
        } else {
          showActions = false;
        }
      } else {
        const b = single.entity as Building;
        const def = BUILDINGS[b.type];
        enemy = b.team !== game.localTeam;
        hp = b.hp;
        maxHp = b.maxHp;
        sig = `building|${b.id}|${b.type}|${b.team}`;
        iconKey = def.icon;
        name = def.name.toUpperCase();
        role = def.role;
        tag = FACTION_LABEL[b.team].toUpperCase();
        if (def.weapon) {
          stats = [['DAMAGE', `${def.weapon.damage}`], ['RANGE', `${def.weapon.range.toFixed(1)} tiles`], ['POWER', `${def.power}`]];
        } else {
          stats = [['POWER', `${def.power > 0 ? '+' : ''}${def.power}`], ['SIGHT', `${def.sight.toFixed(1)} tiles`], ['SIZE', `${def.w} × ${def.h}`]];
        }
        if (!enemy && (b.type === 'barracks' || b.type === 'factory')) stats.push(['RALLY', b.hasRally ? 'SET' : 'RMB TO SET']);
        showActions = false;
      }
    } else {
      // Squad / task-force summary.
      const count = ownUnits.length;
      if (count > 0) {
        const byType = new Map<string, number>();
        for (const r of ownUnits) {
          const u = r.entity as import('./game/engine').Unit;
          byType.set(u.type, (byType.get(u.type) ?? 0) + 1);
          hp += u.hp;
          maxHp += u.maxHp;
        }
        sig = `squad|${ownUnits.map((r) => `${r.id}:${(r.entity as import('./game/engine').Unit).type}`).join(',')}`;
        iconKey = UNITS[(ownUnits[0].entity as import('./game/engine').Unit).type].icon;
        name = 'TASK FORCE';
        role = [...byType.entries()].map(([t, n]) => `${n}× ${UNITS[t as UnitTypeId].name}`).join(' · ');
        tag = FACTION_LABEL[game.localTeam].toUpperCase();
        enemy = false;
        const hCount = ownUnits.filter((r) => (r.entity as import('./game/engine').Unit).type === 'harvester').length;
        const combat = count - hCount;
        stats = [['UNITS', String(count)], ['COMBAT', String(combat)], ['HARVESTERS', String(hCount)]];
        attack = combat > 0;
        stop = true;
        harvest = hCount > 0;
      } else {
        const e = refs[0].entity;
        enemy = e.team !== game.localTeam;
        hp = e.hp;
        maxHp = e.maxHp;
        tag = FACTION_LABEL[e.team].toUpperCase();
        if (refs[0].kind === 'unit') {
          const def = UNITS[(e as import('./game/engine').Unit).type];
          sig = `other|${refs.map((r) => r.id).join(',')}`;
          iconKey = def.icon; name = def.name.toUpperCase(); role = `${refs.length} selected`;
        } else {
          const def = BUILDINGS[(e as import('./game/engine').Building).type];
          sig = `other|${refs.map((r) => r.id).join(',')}`;
          iconKey = def.icon; name = def.name.toUpperCase(); role = def.role;
        }
        showActions = false;
      }
    }

    const hpRatio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const hpSig = `${Math.round(hpRatio * 200)}|${Math.ceil(hp)}/${maxHp}`;
    if (hpSig !== this.lastSelHpSig) {
      this.lastSelHpSig = hpSig;
      this.selHpFill.style.width = `${(hpRatio * 100).toFixed(1)}%`;
      this.selHpFill.style.background = hpRatio > 0.55 ? '#78f2a8' : hpRatio > 0.28 ? '#ffc857' : '#ff5d4b';
      this.selHpText.textContent = `${Math.ceil(hp)} / ${maxHp}`;
    }
    const statsHtml = stats.map(([k, v]) => `<div class="sel-stat"><span>${k}</span><strong>${v}</strong></div>`).join('');
    if (statsHtml !== this.lastSelStats) {
      this.lastSelStats = statsHtml;
      this.selStats.innerHTML = statsHtml;
    }

    if (sig !== this.lastSelSig) {
      this.lastSelSig = sig;
      this.selName.textContent = name;
      this.selRole.textContent = role;
      this.selTag.textContent = tag;
      this.selTag.classList.toggle('enemy', enemy);
      this.selContent.classList.toggle('is-enemy', enemy);
      if (this.lastPortrait !== iconKey + (enemy ? '|e' : '|p')) {
        this.lastPortrait = iconKey + (enemy ? '|e' : '|p');
        this.selPortrait.innerHTML = icon(iconKey);
      }
      this.selActions.classList.toggle('hidden', !showActions);
    }
    if (showActions) this.setActionVisibility(attack, stop, harvest);
  }

  // ---------------------------------------------------------------- modals

  openModal(kind: ModalKind, game: Game | null, result: 'win' | 'lose' | null = null, notice?: NoticeData): void {
    let html = '';
    const online = !!game && game.netMode !== 'local';
    if (kind === 'manual') {
      html = `
        <div class="modal-head">
          <span class="eyebrow">FIELD MANUAL // CONTROLS</span>
          <h2 id="modal-title">COMMAND <span>SHEET</span></h2>
          <p>Everything a sector commander needs. The sidebar queues production. The battlefield takes orders with the mouse, keyboard, or touch.</p>
        </div>
        ${controlsGridHTML()}
        <div class="manual-tips">
          <div><strong>ECONOMY</strong><span>Harvesters work automatically. Each new Refinery includes a free Harvester.</span></div>
          <div><strong>POWER</strong><span>If power use exceeds output, production slows to half speed.</span></div>
          <div><strong>VICTORY</strong><span>Destroy every Crimson Dominion structure. Protect your Command Hub.</span></div>
          <div><strong>FULLSCREEN</strong><span>Use the fullscreen button in the top bar, or F11 on a PC. On a phone the game asks for fullscreen landscape when you deploy.</span></div>
        </div>
        <div class="modal-actions"><button type="button" class="btn-primary" data-modal="close">CLOSE BRIEFING</button></div>`;
    } else if (kind === 'pause' && game) {
      html = `
        <div class="modal-head">
          <span class="eyebrow">OPERATION PAUSED</span>
          <h2 id="modal-title">TACTICAL <span>HOLD</span></h2>
          <p>Mission clock <b>${formatTime(game.time)}</b> · Difficulty <b>${DIFFICULTIES[game.difficulty].name}</b> · ${game.remainingEnemyBuildings()} Dominion structures remain.</p>
        </div>
        ${controlsGridHTML()}
        <div class="modal-actions split">
          <button type="button" class="btn-primary" data-modal="resume">${icon('play')} RESUME OPERATION</button>
          <button type="button" class="btn-ghost" data-modal="restart">${icon('restart')} RESTART</button>
          <button type="button" class="btn-ghost" data-modal="sound" id="modal-sound-label">SOUND: ${this.btnSound.classList.contains('is-muted') ? 'OFF' : 'ON'}</button>
          <button type="button" class="btn-ghost danger" data-modal="menu">${icon('home')} ABORT TO MENU</button>
        </div>`;
    } else if ((kind === 'win' || kind === 'lose') && game) {
      const s = game.stats;
      const eyebrow = online
        ? `ONLINE 1v1 // ${result === 'win' ? 'VICTORY' : 'DEFEAT'}`
        : result === 'win' ? 'OPERATION COMPLETE // SECTOR SECURED' : 'OPERATION FAILED // HUB LOST';
      const copy = online
        ? result === 'win'
          ? 'Every enemy structure is destroyed. Sector 07 is yours, commander. Well fought.'
          : 'Your Command Hub has fallen. Your opponent holds Sector 07 this time. Return to the lobby and demand a rematch.'
        : result === 'win'
          ? 'The Crimson Dominion has been broken. Vanguard colors fly over Sector 07.'
          : 'The Dominion overran your Command Hub. Regroup, rebuild, and take Sector 07 back.';
      html = `
        <div class="modal-head result">
          <span class="eyebrow">${eyebrow}</span>
          <h2 id="modal-title">${result === 'win' ? 'SECTOR <span>SECURED</span>' : 'COMMAND HUB <span class="bad">LOST</span>'}</h2>
          <p>${copy}</p>
        </div>
        <div class="result-stats">
          <div><span>MISSION TIME</span><strong>${formatTime(game.time)}</strong></div>
          <div><span>ENEMIES DESTROYED</span><strong>${s.enemiesDestroyed}</strong></div>
          <div><span>UNITS BUILT</span><strong>${s.unitsBuilt}</strong></div>
          <div><span>AETHERIUM HARVESTED</span><strong>${Math.round(s.creditsHarvested).toLocaleString('en-US')}</strong></div>
          <div><span>UNITS LOST</span><strong>${s.unitsLost}</strong></div>
          <div><span>STRUCTURES LOST</span><strong>${s.buildingsLost}</strong></div>
          <div><span>${online ? 'MODE' : 'DIFFICULTY'}</span><strong>${online ? 'ONLINE 1v1' : DIFFICULTIES[game.difficulty].name}</strong></div>
          <div><span>ORBITAL STRIKES</span><strong>${s.strikesUsed}</strong></div>
        </div>
        ${online ? `<p class="mp-result-note">Rematch restarts the battle for both commanders in this same room. Both must accept.</p>
        <p class="mp-rematch-status" id="mp-rematch-status"></p>` : ''}
        <div class="modal-actions split">
          <button type="button" class="btn-primary" data-modal="${online ? 'rematch' : 'again'}">${icon('restart')} ${online ? 'REMATCH' : result === 'win' ? 'PLAY AGAIN' : 'RETRY OPERATION'}</button>
          <button type="button" class="btn-ghost" data-modal="menu">${icon('home')} MAIN MENU</button>
        </div>`;
    } else if (kind === 'netmenu' && game) {
      html = `
        <div class="modal-head">
          <span class="eyebrow">ONLINE 1v1 // LINK ACTIVE</span>
          <h2 id="modal-title">TACTICAL <span>MENU</span></h2>
          <p>Battle clock <b>${formatTime(game.time)}</b> · ${game.remainingEnemyBuildings()} enemy structures remain. The battle keeps running while this menu is open.</p>
        </div>
        <div class="modal-actions split">
          <button type="button" class="btn-primary" data-modal="resume">${icon('play')} RESUME BATTLE</button>
          <button type="button" class="btn-ghost" data-modal="sound" id="modal-sound-label">SOUND: ${this.btnSound.classList.contains('is-muted') ? 'OFF' : 'ON'}</button>
          <button type="button" class="btn-ghost danger" data-modal="leave">${icon('close')} LEAVE MATCH</button>
        </div>`;
    } else if (kind === 'notice') {
      html = `
        <div class="modal-head">
          <span class="eyebrow">${notice?.eyebrow ?? 'CONNECTION LOST'}</span>
          <h2 id="modal-title">${notice?.title ?? 'LINK <span class="bad">SEVERED</span>'}</h2>
          <p>${notice?.body ?? 'The connection to the other commander was lost.'}</p>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn-primary" data-modal="menu">${icon('home')} MAIN MENU</button>
        </div>`;
    } else if (kind === 'mp') {
      html = `
        <div class="mp-head">
          <div class="modal-head">
            <span class="eyebrow">TACTICAL NET // ONLINE 1v1</span>
            <h2 id="modal-title">MULTIPLAYER <span>LOBBY</span></h2>
            <p>Duel another commander in real time. Host the room and share the code, or enter a friend's code to join. Both sides start with the same base.</p>
          </div>
          <button type="button" class="mp-close" data-modal="close" aria-label="Close multiplayer lobby">${icon('close')}</button>
        </div>
        <div class="mp-wake" role="note">${icon('clock')}<span>The free room server can take about a minute to wake up. If opening or joining a room is slow, wait a moment and try again.</span></div>
        <div class="mp-grid">
          <div class="mp-card host" id="mp-host-card">
            <span class="mp-crest" aria-hidden="true">${icon('shield')}</span>
            <span class="mp-step"><b>01</b> // HOST</span>
            <h3>CREATE ROOM</h3>
            <p>You command the <b>Vanguard</b>. Your opponent joins as the <b>Crimson Dominion</b>.</p>
            <button type="button" class="btn-primary" data-mp="create" id="mp-create">${icon('network')} CREATE ROOM</button>
            <div class="mp-code-panel hidden" id="mp-code-wrap">
              <div><span>ROOM CODE</span><br><strong class="mp-code" id="mp-code">----</strong></div>
              <button type="button" class="btn-ghost" data-mp="copy" id="mp-copy" aria-label="Copy room code">${icon('copy')}<span>COPY</span></button>
            </div>
            <p class="mp-status-row"><span class="mp-status-ico" id="mp-host-ico" aria-hidden="true"></span><span class="mp-status" id="mp-host-status" role="status" aria-live="polite">Create a room to get a share code.</span></p>
          </div>
          <div class="mp-vs" aria-hidden="true"><span><b>VS</b></span></div>
          <div class="mp-card guest" id="mp-guest-card">
            <span class="mp-crest" aria-hidden="true">${icon('target')}</span>
            <span class="mp-step"><b>02</b> // GUEST</span>
            <h3>JOIN ROOM</h3>
            <p>You command the <b>Crimson Dominion</b>. Enter the room code from your opponent.</p>
            <div class="mp-join-col">
              <input type="text" id="mp-code-input" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ENTER CODE" aria-label="Room code" aria-invalid="false" />
              <button type="button" class="btn-primary" data-mp="join" id="mp-join" disabled>${icon('forward')} JOIN ROOM</button>
            </div>
            <p class="mp-status-row"><span class="mp-status-ico" id="mp-join-ico" aria-hidden="true"></span><span class="mp-status" id="mp-join-status" role="status" aria-live="polite">Enter the room code to join.</span></p>
          </div>
        </div>
        <div class="mp-note"><strong>HOW IT WORKS</strong> Each commander starts with a Hub, Refinery, Fusion Plant, Turret, Harvester and three soldiers. Destroy every enemy structure to win. The host's browser runs the battle; keep this tab open, and press <kbd>Esc</kbd> in battle for the online menu.</div>
        <div class="mp-steps" aria-label="How online 1v1 works">
          <div><span>1</span><div><strong>Create or join</strong><em>Host makes a room, guest enters the code</em></div></div>
          <div><span>2</span><div><strong>Share the code</strong><em>Send the 4-character code to your friend</em></div></div>
          <div><span>3</span><div><strong>Battle starts</strong><em>Both commanders deploy at once</em></div></div>
        </div>`;
    }
    this.modalCard.className = `modal-card modal-${kind}${result ? ' result-' + result : ''}`;
    this.modalCard.innerHTML = html;
    this.modalRoot.classList.remove('hidden');
    this.modalRoot.dataset.kind = kind;
  }

  closeModal(): void {
    this.modalRoot.classList.add('hidden');
    this.modalRoot.dataset.kind = '';
    this.modalCard.innerHTML = '';
  }

  /** Updates the lobby status icon and live tone for a status line. */
  setLobbyStatus(target: 'host' | 'join', tone: string): void {
    const ico = this.modalCard.querySelector<HTMLElement>(target === 'join' ? '#mp-join-ico' : '#mp-host-ico');
    if (!ico) return;
    ico.className = 'mp-status-ico';
    if (tone === 'busy') { ico.classList.add('is-spin'); ico.innerHTML = icon('restart'); }
    else if (tone === 'ok') { ico.classList.add('is-ok'); ico.innerHTML = icon('check'); }
    else if (tone === 'err') { ico.classList.add('is-err'); ico.innerHTML = icon('warning'); }
    else if (tone === 'warn') { ico.classList.add('is-warn'); ico.innerHTML = icon('warning'); }
    else { ico.innerHTML = ''; }
  }

  /** Flips the guest card into its joined state. */
  setLobbyGuestJoined(joined: boolean): void {
    this.modalCard.querySelector<HTMLElement>('#mp-guest-card')?.classList.toggle('is-success', joined);
  }

  modalKind(): string {
    return this.modalRoot.classList.contains('hidden') ? '' : this.modalRoot.dataset.kind ?? '';
  }
}

export { STRIKE };
