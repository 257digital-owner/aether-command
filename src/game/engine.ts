// Simulation engine for Aether Command.

import {
  UNITS, BUILDINGS, DAMAGE_MULT, DIFFICULTIES, STRIKE, COLORS,
  type Team, type UnitDef, type UnitTypeId, type BuildingTypeId, type BuildingDef,
  type DamageType, type DifficultyId, type UnitCategory, type BuildingWeapon, type ArmorClass,
} from './data';
import {
  GameMap, MAP_W, MAP_H, T_GROUND, tileToIso, isoToTile, idx, TILE_W, TILE_H,
  type Vec, type PassablePos,
} from './map';

let particleCapValue: number | null = null;
/** Particle budget: 350 on desktop, 180 on coarse-pointer phones. */
function particleCap(): number {
  if (particleCapValue === null) {
    particleCapValue = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches ? 180 : 350;
  }
  return particleCapValue;
}

export type GameMode = 'demo' | 'play' | 'won' | 'lost';
export type HarvesterState = 'idle' | 'movingField' | 'harvesting' | 'movingRefinery' | 'unloading';

export type Order =
  | { type: 'idle' }
  | { type: 'move'; x: number; y: number; gx: number; gy: number }
  | { type: 'attackMove'; x: number; y: number; gx: number; gy: number }
  | { type: 'attack'; targetId: number; resumeX?: number; resumeY?: number };

export interface Unit {
  id: number;
  team: Team;
  type: UnitTypeId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  facing: number;
  turretFacing: number;
  flip: 1 | -1;
  cooldown: number;
  scanTimer: number;
  repathTimer: number;
  path: Vec[];
  order: Order;
  dead: boolean;
  hitFlash: number;
  recoil: number;
  walking: boolean;
  dustTimer: number;
  // harvester
  hState: HarvesterState;
  hTile: number | null;
  refineryId: number;
  unloadTimer: number;
  cargo: number;
  retryTimer: number;
}

export interface Building {
  id: number;
  team: Team;
  type: BuildingTypeId;
  tx: number;
  ty: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  complete: boolean;
  buildProgress: number;
  buildTime: number;
  cooldown: number;
  targetId: number;
  turretAngle: number;
  scanTimer: number;
  dead: boolean;
  hitFlash: number;
  smokeTimer: number;
  dockTx: number;
  dockTy: number;
  hasRally: boolean;
  rallyTx: number;
  rallyTy: number;
}

export interface ProdItem {
  id: number;
  type: UnitTypeId;
  remaining: number;
  total: number;
}

export interface PowerState {
  produced: number;
  used: number;
  low: boolean;
}

export interface Projectile {
  kind: 'rocket' | 'shell';
  team: Team;
  x: number;
  y: number;
  tx: number;
  ty: number;
  targetId: number;
  speed: number;
  damage: number;
  damageType: DamageType;
  splash: number;
  sourceId: number;
  sourceType: string;
  life: number;
  trailTimer: number;
}

export interface Ballistic {
  team: Team;
  kind: 'grenade' | 'artillery';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  duration: number;
  height: number;
  damage: number;
  damageType: DamageType;
  splash: number;
  sourceId: number;
  sourceType: string;
}

export interface Tracer {
  x1: number; y1: number; x2: number; y2: number;
  life: number; maxLife: number; width: number; color: string;
}

export type ParticleKind = 'smoke' | 'fire' | 'spark' | 'debris' | 'dust' | 'ring' | 'flash';

export interface Particle {
  kind: ParticleKind;
  x: number; y: number;
  vx: number; vy: number;
  life: number; maxLife: number;
  size: number; grow: number;
  color: string;
  gravity: number;
  drag: number;
}

export interface Alert {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'warn' | 'bad';
  remaining: number;
  duration: number;
  x?: number;
  y?: number;
}

export interface SfxEvent {
  name: string;
  x?: number;
  y?: number;
}

export interface Strike {
  team: Team;
  elapsed: number;
  tx: number;
  ty: number;
  blastsLeft: number;
  nextBlast: number;
  lastBlast: number;
  seed: number;
  dead: boolean;
}

export interface Stats {
  creditsHarvested: number;
  unitsBuilt: number;
  unitsLost: number;
  enemiesDestroyed: number;
  buildingsBuilt: number;
  buildingsLost: number;
  strikesUsed: number;
}

export interface AiState {
  prodTimer: number;
  waveTimer: number;
  wavesLaunched: number;
}

export type EntityRef =
  | { kind: 'unit'; id: number; entity: Unit }
  | { kind: 'building'; id: number; entity: Building };

interface AttackSource {
  team: Team;
  x: number;
  y: number;
  sourceId: number;
  sourceType: string;
  damage: number;
  damageType: DamageType;
  splash?: number;
  projSpeed?: number;
  flashColor?: string;
}

const UNIT_PRODUCER: Record<UnitCategory, BuildingTypeId> = { infantry: 'barracks', vehicle: 'factory' };
export const MAX_QUEUE = 5;

export type NetMode = 'local' | 'host' | 'guest';
export type TeamQueues = Record<UnitCategory, ProdItem[]>;

/** Orders a guest sends to the host. Team is assigned by the host, never trusted from the wire. */
export type NetCommand =
  | { kind: 'move'; ids: number[]; tx: number; ty: number }
  | { kind: 'attackMove'; ids: number[]; tx: number; ty: number }
  | { kind: 'attack'; ids: number[]; targetId: number }
  | { kind: 'stop'; ids: number[] }
  | { kind: 'harvest'; ids: number[] }
  | { kind: 'enqueue'; type: UnitTypeId }
  | { kind: 'cancelQueue'; cat: UnitCategory; id: number }
  | { kind: 'place'; type: BuildingTypeId; tx: number; ty: number }
  | { kind: 'rally'; ids: number[]; tx: number; ty: number }
  | { kind: 'strike'; tx: number; ty: number };

export interface UnitSnap {
  id: number; team: Team; type: UnitTypeId; x: number; y: number; hp: number; maxHp: number;
  facing: number; turretFacing: number; flip: 1 | -1; hitFlash: number; recoil: number; walking: boolean;
  hState: HarvesterState; hTile: number | null; refineryId: number; cargo: number; unloadTimer: number;
}

export interface BuildingSnap {
  id: number; team: Team; type: BuildingTypeId; tx: number; ty: number; w: number; h: number;
  hp: number; maxHp: number; complete: boolean; buildProgress: number; turretAngle: number; hitFlash: number;
  dockTx: number; dockTy: number; hasRally?: boolean; rallyTx?: number; rallyTy?: number;
}

export interface PvpSnapshot {
  time: number;
  mode: GameMode;
  nextId: number;
  credits: Record<Team, number>;
  power: Record<Team, PowerState>;
  stats: Record<Team, Stats>;
  queues: Record<Team, TeamQueues>;
  strikeCooldowns: Record<Team, number>;
  enemyInitialBuildings: number;
  crystals: [number, number][];
  units: UnitSnap[];
  buildings: BuildingSnap[];
  projectiles: Projectile[];
  ballistics: Ballistic[];
  tracers: Tracer[];
  particles: Particle[];
  strikes: Strike[];
  alerts: Alert[];
  sfx: SfxEvent[];
}

function otherTeam(team: Team): Team {
  return team === 'player' ? 'enemy' : 'player';
}

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

function turnToward(cur: number, target: number, maxStep: number): number {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + clamp(d, -maxStep, maxStep);
}

export class Game {
  map: GameMap;
  mode: GameMode = 'demo';
  difficulty: DifficultyId = 'veteran';
  time = 0;
  nextId = 1;
  units: Unit[] = [];
  buildings: Building[] = [];
  credits: Record<Team, number> = { player: 0, enemy: 0 };
  power: Record<Team, PowerState> = {
    player: { produced: 0, used: 0, low: false },
    enemy: { produced: 0, used: 0, low: false },
  };
  /** Team controlled by the local user. The guest controls 'enemy'; the host controls 'player'. */
  localTeam: Team = 'player';
  netMode: NetMode = 'local';
  /** Set on guests: sends orders to the host. */
  commandSender: ((cmd: NetCommand) => void) | null = null;
  queuesByTeam: Record<Team, TeamQueues> = {
    player: { infantry: [], vehicle: [] },
    enemy: { infantry: [], vehicle: [] },
  };
  get queues(): TeamQueues { return this.queuesByTeam[this.localTeam]; }
  selectedIds = new Set<number>();
  placingType: BuildingTypeId | null = null;
  attackMoveTargeting = false;
  strikeTargeting = false;
  strikeCooldowns: Record<Team, number> = { player: 0, enemy: 0 };
  strikes: Strike[] = [];
  particles: Particle[] = [];
  tracers: Tracer[] = [];
  projectiles: Projectile[] = [];
  ballistics: Ballistic[] = [];
  alerts: Alert[] = [];
  sfxQueue: SfxEvent[] = [];
  /** Battle statistics for both sides; `stats` returns the local commander's view. */
  statsByTeam: Record<Team, Stats> = { player: this.emptyStats(), enemy: this.emptyStats() };
  get stats(): Stats { return this.statsByTeam[this.localTeam]; }
  ai: AiState = { prodTimer: 5, waveTimer: 55, wavesLaunched: 0 };
  enemyInitialBuildings = 0;
  lastAlert: Alert | null = null;
  private visionTimer = 0;
  private alertSeq = 1;
  private lowPowerWarned = false;
  private underAttackAt = -99;
  private demoMode = true;
  private netGoals = new Map<number, { x: number; y: number }>();
  /** Lazily built id -> entity map (kept in sync on spawn/kill) so lookups are O(1). */
  private idIndex: Map<number, Unit | Building> | null = null;

  get foeTeam(): Team { return otherTeam(this.localTeam); }

  constructor(map: GameMap) {
    this.map = map;
    this.startDemo();
  }

  private emptyStats(): Stats {
    return { creditsHarvested: 0, unitsBuilt: 0, unitsLost: 0, enemiesDestroyed: 0, buildingsBuilt: 0, buildingsLost: 0, strikesUsed: 0 };
  }

  // ---------------------------------------------------------------- setup

  startDemo(): void {
    this.demoMode = true;
    this.difficulty = 'veteran';
    this.localTeam = 'player';
    this.netMode = 'local';
    this.commandSender = null;
    this.resetWorld('demo');
    // Dress the base for the attract scene.
    const extras: [BuildingTypeId, number, number][] = [['radar', 20, 35], ['barracks', 20, 38], ['turret', 14, 44]];
    for (const [t, tx, ty] of extras) {
      if (this.canPlaceOnEmpty(t, tx, ty)) this.addBuilding('player', t, tx, ty, true, true);
    }
    this.spawnUnit('player', 'titan', 22.5, 35.5, 0.3);
    this.spawnUnit('player', 'titan', 24.5, 31.5, -0.4);
    this.spawnUnit('player', 'buggy', 22.5, 32.5, 0.1);
    this.recalcPower('player');
    this.recalcPower('enemy');
    this.computeVisionNow();
  }

  startSkirmish(difficulty: DifficultyId): void {
    this.demoMode = false;
    this.difficulty = difficulty;
    this.localTeam = 'player';
    this.netMode = 'local';
    this.commandSender = null;
    this.resetWorld('play');
    this.mode = 'play';
    const diff = DIFFICULTIES[difficulty];
    this.credits = { player: diff.playerCredits, enemy: diff.aiCredits };
    this.ai = { prodTimer: 4.5, waveTimer: diff.firstWave, wavesLaunched: 0 };
    this.addAlert('Command Hub online. Establish your base.', 'info', 16.5, 40.5);
    this.addAlert('Harvesters auto-mine Aetherium. Right-click or tap a crystal field to redirect.', 'info');
  }

  /** Starts an online 1v1 match. Hosts simulate the battle; guests wait for host snapshots. */
  startPvp(team: Team, role: 'host' | 'guest'): void {
    this.demoMode = false;
    this.difficulty = 'veteran';
    this.netMode = role;
    this.commandSender = null;
    if (role === 'host') {
      this.localTeam = 'player';
      this.resetWorld('play', true);
      this.mode = 'play';
      this.addAlert('Online match started. Destroy the enemy Command Hub.', 'info', 16.5, 40.5);
      this.addAlert('Both commanders start with the same base. Good luck.', 'info');
      return;
    }
    // Guest: start from an empty board until the first snapshot arrives.
    this.resetWorld('play', true);
    this.units = [];
    this.buildings = [];
    this.map.reset();
    this.localTeam = team;
    this.netMode = 'guest';
    this.mode = 'play';
    this.credits = { player: 0, enemy: 0 };
    this.power = { player: { produced: 0, used: 0, low: false }, enemy: { produced: 0, used: 0, low: false } };
    this.alerts = [];
    this.enemyInitialBuildings = 4;
    this.computeVisionNow();
  }

  private resetWorld(mode: GameMode, pvp = false): void {
    this.mode = mode;
    this.time = 0;
    this.nextId = 1;
    this.units = [];
    this.buildings = [];
    this.idIndex = null;
    this.queuesByTeam = { player: { infantry: [], vehicle: [] }, enemy: { infantry: [], vehicle: [] } };
    this.strikeCooldowns = { player: 0, enemy: 0 };
    this.netGoals.clear();
    this.selectedIds.clear();
    this.placingType = null;
    this.attackMoveTargeting = false;
    this.strikeTargeting = false;
    this.strikes = [];
    this.particles = [];
    this.tracers = [];
    this.projectiles = [];
    this.ballistics = [];
    this.alerts = [];
    this.sfxQueue = [];
    this.statsByTeam = { player: this.emptyStats(), enemy: this.emptyStats() };
    this.alertSeq = 1;
    this.lastAlert = null;
    this.visionTimer = 0;
    this.lowPowerWarned = false;
    this.underAttackAt = -99;
    this.credits = { player: this.demoMode ? 3000 : DIFFICULTIES[this.difficulty].playerCredits, enemy: 2400 };
    this.map.reset();

    if (pvp) {
      this.setupPvpBase('player');
      this.setupPvpBase('enemy');
      this.credits = { player: 3000, enemy: 3000 };
      this.enemyInitialBuildings = 4;
      this.recalcPower('player', true);
      this.recalcPower('enemy', true);
      this.lowPowerWarned = false;
      this.computeVisionNow();
      this.balanceCheck();
      return;
    }

    // Player forward operating base.
    this.addBuilding('player', 'hub', 15, 39, true, true);
    this.addBuilding('player', 'refinery', 11, 39, true, true);
    this.addBuilding('player', 'power', 18, 38, true, true);
    this.addBuilding('player', 'turret', 20, 41, true, true);
    const pRef = this.buildings.find((b) => b.team === 'player' && b.type === 'refinery')!;
    this.spawnUnit('player', 'harvester', pRef.dockTx + 0.5, pRef.dockTy + 0.5, 0.5);
    this.spawnUnit('player', 'rifleman', 15.5, 43.5, 0.4);
    this.spawnUnit('player', 'rifleman', 16.5, 43.5, 0.2);
    this.spawnUnit('player', 'rocketeer', 17.5, 43.5, 0.1);

    // Crimson Dominion fortress (mirrored, plus support structures).
    this.addBuilding('enemy', 'hub', 36, 12, true, true);
    this.addBuilding('enemy', 'refinery', 40, 13, true, true);
    this.addBuilding('enemy', 'power', 34, 14, true, true);
    this.addBuilding('enemy', 'power', 34, 9, true, true);
    this.addBuilding('enemy', 'barracks', 38, 9, true, true);
    this.addBuilding('enemy', 'factory', 30, 14, true, true);
    this.addBuilding('enemy', 'radar', 34, 18, true, true);
    this.addBuilding('enemy', 'turret', 32, 17, true, true);
    this.addBuilding('enemy', 'turret', 36, 16, true, true);
    const eRef = this.buildings.find((b) => b.team === 'enemy' && b.type === 'refinery')!;
    this.spawnUnit('enemy', 'harvester', eRef.dockTx + 0.5, eRef.dockTy + 0.5, 0.8);
    this.spawnUnit('enemy', 'harvester', 41.5, 15.5, 2.2);
    this.spawnUnit('enemy', 'rifleman', 34.5, 16.5, 2.6);
    this.spawnUnit('enemy', 'rifleman', 35.5, 16.5, 2.6);
    this.spawnUnit('enemy', 'rocketeer', 33.5, 16.5, 2.6);
    this.spawnUnit('enemy', 'buggy', 33.5, 17.5, 2.4);

    this.enemyInitialBuildings = this.buildings.filter((b) => b.team === 'enemy').length;
    this.recalcPower('player', true);
    this.recalcPower('enemy', true);
    this.lowPowerWarned = false;
    this.computeVisionNow();
    this.balanceCheck();
  }

  /** Builds a mirrored starting base for online 1v1 play. */
  private setupPvpBase(team: Team): void {
    if (team === 'player') {
      this.addBuilding('player', 'hub', 15, 39, true, true);
      this.addBuilding('player', 'refinery', 11, 39, true, true);
      this.addBuilding('player', 'power', 18, 38, true, true);
      this.addBuilding('player', 'turret', 20, 41, true, true);
      const ref = this.buildings.find((b) => b.team === 'player' && b.type === 'refinery')!;
      this.spawnUnit('player', 'harvester', ref.dockTx + 0.5, ref.dockTy + 0.5, 0.5);
      this.spawnUnit('player', 'rifleman', 15.5, 43.5, 0.4);
      this.spawnUnit('player', 'rifleman', 16.5, 43.5, 0.2);
      this.spawnUnit('player', 'rocketeer', 17.5, 43.5, 0.1);
      return;
    }
    this.addBuilding('enemy', 'hub', 36, 12, true, true);
    this.addBuilding('enemy', 'refinery', 40, 13, true, true);
    this.addBuilding('enemy', 'power', 34, 14, true, true);
    this.addBuilding('enemy', 'turret', 33, 12, true, true);
    const ref = this.buildings.find((b) => b.team === 'enemy' && b.type === 'refinery')!;
    this.spawnUnit('enemy', 'harvester', ref.dockTx + 0.5, ref.dockTy + 0.5, 2.6);
    this.spawnUnit('enemy', 'rifleman', 38.5, 10.5, 2.6);
    this.spawnUnit('enemy', 'rifleman', 37.5, 10.5, 2.6);
    this.spawnUnit('enemy', 'rocketeer', 36.5, 10.5, 2.6);
  }

  private balanceCheck(): void {
    // Relocates any pre-placed unit that happens to sit on a blocked tile (safety net for map edits).
    for (const u of this.units) {
      if (this.map.blockedAtFrac(u.x, u.y)) {
        const np = this.map.nearestPassable(u.x, u.y, 12);
        if (np) { u.x = np.x; u.y = np.y; }
      }
    }
  }

  private addBuilding(team: Team, type: BuildingTypeId, tx: number, ty: number, complete: boolean, silent: boolean): Building {
    const def = BUILDINGS[type];
    const id = this.nextId++;
    const b: Building = {
      id, team, type, tx, ty, w: def.w, h: def.h, hp: def.hp, maxHp: def.hp,
      complete, buildProgress: complete ? 1 : 0, buildTime: def.buildTime,
      cooldown: 0, targetId: 0, turretAngle: team === 'player' ? -0.6 : 2.5, scanTimer: 0,
      dead: false, hitFlash: 0, smokeTimer: Math.random(), dockTx: tx, dockTy: ty,
      hasRally: false, rallyTx: tx + def.w / 2, rallyTy: ty + def.h + 1.4,
    };
    this.map.setOcc(tx, ty, def.w, def.h, id);
    const dock = this.map.nearestPassable(tx + def.w / 2, ty + def.h + 0.35, 7);
    if (dock) { b.dockTx = dock.tx; b.dockTy = dock.ty; }
    this.buildings.push(b);
    this.idIndex?.set(id, b);
    if (complete) {
      this.recalcPower(team, true);
      if (!silent) this.onBuildingComplete(b);
    }
    return b;
  }

  private onBuildingComplete(b: Building): void {
    const def = BUILDINGS[b.type];
    this.recalcPower(b.team);
    this.statsByTeam[b.team].buildingsBuilt++;
    const iso = tileToIso(b.tx + b.w / 2, b.ty + b.h / 2);
    this.spawnRing(iso.x, iso.y, 16, 70, COLORS[b.team].primary, 0.5);
    for (let i = 0; i < 10; i++) this.spawnSpark(iso.x, iso.y - 10, 1);
    const own = b.team === this.localTeam;
    if (own) this.emitSfx('complete', b.tx + b.w / 2, b.ty + b.h / 2);
    if (own || this.netMode !== 'local') {
      // In online play both commanders are told which side finished a structure.
      const fac = this.netMode === 'local' ? '' : b.team === 'player' ? 'Vanguard ' : 'Crimson ';
      const tone = own ? 'good' : 'info';
      if (b.type === 'radar') this.addAlert(`${fac}Radar Uplink online — Orbital Strike available [F].`, tone, b.tx + b.w / 2, b.ty + b.h / 2);
      else if (b.type === 'refinery') this.addAlert(`${fac}Refinery online — Harvester deployed.`, tone, b.tx + b.w / 2, b.ty + b.h / 2);
      else this.addAlert(`${fac}Construction complete: ${def.name}`, tone, b.tx + b.w / 2, b.ty + b.h / 2);
    }
    if (b.type === 'refinery') {
      const h = this.spawnUnit(b.team, 'harvester', b.dockTx + 0.5, b.dockTy + 0.5, Math.random() * 6);
      if (b.team === 'enemy') h.facing = 2.4;
    }
    this.computeVisionNow();
  }

  private spawnUnit(team: Team, type: UnitTypeId, x: number, y: number, facing = 0): Unit {
    const def = UNITS[type];
    const u: Unit = {
      id: this.nextId++, team, type, x, y, hp: def.hp, maxHp: def.hp,
      facing, turretFacing: facing, flip: team === 'enemy' ? -1 : 1,
      cooldown: 0, scanTimer: Math.random() * 0.3, repathTimer: 0, path: [], order: { type: 'idle' },
      dead: false, hitFlash: 0, recoil: 0, walking: false, dustTimer: Math.random(),
      hState: 'idle', hTile: null, refineryId: -1, unloadTimer: 0, cargo: 0, retryTimer: 0,
    };
    this.units.push(u);
    this.idIndex?.set(u.id, u);
    return u;
  }

  // ---------------------------------------------------------------- queries

  getUnitDef(u: Unit): UnitDef { return UNITS[u.type]; }
  getBuildingDef(b: Building): BuildingDef { return BUILDINGS[b.type]; }

  buildingCenter(b: Building): Vec {
    return { x: b.tx + b.w / 2, y: b.ty + b.h / 2 };
  }
  dockCenter(b: Building): Vec {
    return { x: b.dockTx + 0.5, y: b.dockTy + 0.5 };
  }

  findEntity(id: number): EntityRef | null {
    let idx = this.idIndex;
    if (!idx) {
      idx = new Map<number, Unit | Building>();
      for (const b of this.buildings) if (!b.dead) idx.set(b.id, b);
      for (const u of this.units) if (!u.dead) idx.set(u.id, u);
      this.idIndex = idx;
    }
    const e = idx.get(id);
    if (!e || e.dead) return null;
    return 'x' in e ? { kind: 'unit', id, entity: e } : { kind: 'building', id, entity: e };
  }

  isEntityVisible(e: Unit | Building, team: Team = this.localTeam): boolean {
    if (e.team === team) return true;
    if ('x' in e) return this.map.visibleAt(e.x, e.y);
    for (let y = e.ty; y < e.ty + e.h; y++) for (let x = e.tx; x < e.tx + e.w; x++) {
      if (this.map.inBounds(x, y) && this.map.vis[idx(x, y)] === 2) return true;
    }
    return false;
  }

  hasBuilding(team: Team, type: BuildingTypeId, completeOnly = true): boolean {
    return this.buildings.some((b) => b.team === team && b.type === type && !b.dead && (!completeOnly || b.complete));
  }

  getBuilding(team: Team, type: BuildingTypeId, completeOnly = true): Building | undefined {
    return this.buildings.find((b) => b.team === team && b.type === type && !b.dead && (!completeOnly || b.complete));
  }

  getIncompleteBuilding(team: Team): Building | undefined {
    return this.buildings.find((b) => b.team === team && !b.complete && !b.dead);
  }

  /** Number of opposing structures still standing (used by the HUD objective). */
  remainingEnemyBuildings(): number {
    return this.buildings.filter((b) => b.team === this.foeTeam && !b.dead).length;
  }

  getPlayerHub(): Building | undefined {
    return this.getBuilding(this.localTeam, 'hub');
  }

  private recalcPower(team: Team, quiet = false): void {
    let produced = 0;
    let used = 0;
    for (const b of this.buildings) {
      if (b.team !== team || !b.complete || b.dead) continue;
      const p = BUILDINGS[b.type].power;
      if (p > 0) produced += p; else used -= p;
    }
    const low = used > produced;
    const prevLow = this.power[team].low;
    this.power[team] = { produced, used, low };
    if (team === this.localTeam && this.mode === 'play' && !quiet && this.netMode !== 'guest') {
      if (low && !prevLow && !this.lowPowerWarned) {
        this.lowPowerWarned = true;
        this.addAlert('Low power — production slowed. Build a Fusion Plant.', 'warn');
        this.emitSfx('alarm');
      }
      if (!low) this.lowPowerWarned = false;
    }
  }

  unitProducer(type: UnitTypeId): BuildingTypeId {
    return UNIT_PRODUCER[UNITS[type].category];
  }

  unitLockReason(type: UnitTypeId, team: Team = this.localTeam): string | null {
    const def = UNITS[type];
    const producer = this.unitProducer(type);
    if (!this.hasBuilding(team, producer)) return `Requires ${BUILDINGS[producer].name}`;
    if (def.prereq && !this.hasBuilding(team, def.prereq)) return `Requires ${BUILDINGS[def.prereq].name}`;
    if (this.queuesByTeam[team][def.category].length >= MAX_QUEUE) return 'Production queue full';
    if (this.credits[team] < def.cost) return 'Insufficient Aetherium';
    return null;
  }

  buildingLockReason(type: BuildingTypeId, team: Team = this.localTeam): string | null {
    const def = BUILDINGS[type];
    if (!def.buildable) return 'Not available';
    const inc = this.getIncompleteBuilding(team);
    if (inc) return `Construction bay busy (${BUILDINGS[inc.type].name})`;
    if (def.prereq && !this.hasBuilding(team, def.prereq)) return `Requires ${BUILDINGS[def.prereq].name}`;
    if (this.credits[team] < def.cost) return 'Insufficient Aetherium';
    return null;
  }

  strikeInfo(team: Team = this.localTeam): { unlocked: boolean; ok: boolean; cooldown: number; reason: string } {
    const unlocked = this.hasBuilding(team, 'radar');
    const cooldown = Math.max(0, this.strikeCooldowns[team]);
    if (!unlocked) return { unlocked, ok: false, cooldown, reason: 'Requires Radar Uplink' };
    if (cooldown > 0) return { unlocked, ok: false, cooldown, reason: `Recharging ${Math.ceil(cooldown)}s` };
    if (this.mode !== 'play') return { unlocked, ok: false, cooldown, reason: 'Unavailable' };
    return { unlocked, ok: true, cooldown, reason: '' };
  }

  // ---------------------------------------------------------------- selection

  clearSelection(): void { this.selectedIds.clear(); }

  selectEntity(kind: 'unit' | 'building', id: number, additive = false): void {
    if (!additive) this.selectedIds.clear();
    if (additive && this.selectedIds.has(id)) this.selectedIds.delete(id);
    else this.selectedIds.add(id);
  }

  getSelectedUnits(): Unit[] {
    return this.units.filter((u) => u.team === this.localTeam && !u.dead && this.selectedIds.has(u.id));
  }

  getSelectedBuildings(): Building[] {
    return this.buildings.filter((b) => !b.dead && this.selectedIds.has(b.id));
  }

  pruneSelection(): void {
    for (const id of [...this.selectedIds]) {
      const ref = this.findEntity(id);
      if (!ref) this.selectedIds.delete(id);
    }
  }

  pickEntityAt(tx: number, ty: number): EntityRef | null {
    let best: Unit | null = null;
    let bestD = Infinity;
    for (const u of this.units) {
      if (u.dead) continue;
      if (u.team !== this.localTeam && !this.isEntityVisible(u)) continue;
      const def = UNITS[u.type];
      const hitR = def.radius + 0.34;
      const d = Math.hypot(u.x - tx, u.y - ty);
      if (d <= hitR && d < bestD) { bestD = d; best = u; }
    }
    if (best) return { kind: 'unit', id: best.id, entity: best };
    for (const b of this.buildings) {
      if (b.dead) continue;
      if (b.team !== this.localTeam && !this.isEntityVisible(b)) continue;
      if (tx >= b.tx - 0.08 && tx <= b.tx + b.w + 0.08 && ty >= b.ty - 0.08 && ty <= b.ty + b.h + 0.08) {
        return { kind: 'building', id: b.id, entity: b };
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- commands

  private formation(centerTx: number, centerTy: number, count: number): Vec[] {
    const iso = tileToIso(centerTx, centerTy);
    const out: Vec[] = [];
    for (let i = 0; i < count; i++) {
      if (i === 0) { out.push({ x: centerTx, y: centerTy }); continue; }
      const ang = i * 2.39996323;
      const rad = 23 * Math.sqrt(i);
      const t = isoToTile(iso.x + Math.cos(ang) * rad, iso.y + Math.sin(ang) * rad);
      out.push({ x: clamp(t.x, 0.4, MAP_W - 0.4), y: clamp(t.y, 0.4, MAP_H - 0.4) });
    }
    return out;
  }

  private setOrderMove(u: Unit, tx: number, ty: number, type: 'move' | 'attackMove'): boolean {
    let cellX = Math.floor(tx);
    let cellY = Math.floor(ty);
    if (this.map.blockedAt(cellX, cellY)) {
      const np = this.map.nearestPassable(tx, ty, 7);
      if (!np) return false;
      cellX = np.tx;
      cellY = np.ty;
    }
    const path = this.map.findPath(u.x, u.y, cellX + 0.5, cellY + 0.5);
    if (!path || path.length === 0) {
      if (path && path.length === 0) {
        u.path = [];
        u.order = { type, x: cellX + 0.5, y: cellY + 0.5, gx: cellX, gy: cellY };
        return true;
      }
      return false;
    }
    u.path = path;
    u.order = { type, x: cellX + 0.5, y: cellY + 0.5, gx: cellX, gy: cellY };
    u.repathTimer = 0.45;
    return true;
  }

  private unitsForCommand(ids: number[], team: Team): Unit[] {
    const set = new Set(ids);
    return this.units.filter((u) => u.team === team && !u.dead && set.has(u.id));
  }

  /** Shared move / attack-move logic for both teams. */
  private issueMove(ids: number[], team: Team, tx: number, ty: number, attackMove: boolean): void {
    if (this.mode !== 'play') return;
    const units = this.unitsForCommand(ids, team);
    if (!units.length) return;
    const ctxTile = Math.floor(tx);
    const ctyTile = Math.floor(ty);
    const crystal = this.map.crystalAt(ctxTile, ctyTile);
    const dests = this.formation(tx, ty, units.length);
    let issued = 0;
    units.forEach((u, i) => {
      const def = UNITS[u.type];
      if (def.cargo && !attackMove) {
        if (crystal && u.cargo < def.cargo - 1) {
          this.sendHarvesterToField(u, ctxTile, ctyTile);
          issued++;
          return;
        }
        if (u.hState === 'unloading') { u.unloadTimer = 0; }
        u.hState = 'idle';
        u.hTile = null;
        u.retryTimer = 0;
        const d = dests[i];
        if (this.setOrderMove(u, d.x, d.y, 'move')) issued++;
        return;
      }
      if (u.type === 'harvester') return;
      const d = dests[i];
      if (this.setOrderMove(u, d.x, d.y, attackMove ? 'attackMove' : 'move')) {
        issued++;
        u.repathTimer = 0.45;
      }
    });
    if (issued > 0) {
      if (team === this.localTeam) this.emitSfx('ack');
    } else if (team === this.localTeam) {
      this.addAlert('No route available.', 'warn');
    }
  }

  private issueAttack(ids: number[], team: Team, targetId: number): void {
    if (this.mode !== 'play') return;
    const ref = this.findEntity(targetId);
    if (!ref) return;
    const units = this.unitsForCommand(ids, team).filter((u) => u.type !== 'harvester');
    for (const u of units) {
      u.order = { type: 'attack', targetId };
      u.repathTimer = 0;
      u.scanTimer = 0.2;
    }
    if (units.length && team === this.localTeam) this.emitSfx('ack');
  }

  private issueStop(ids: number[], team: Team): void {
    if (this.mode !== 'play') return;
    const units = this.unitsForCommand(ids, team);
    if (!units.length) return;
    for (const u of units) {
      u.order = { type: 'idle' };
      u.path = [];
      u.scanTimer = 0.25;
      if (UNITS[u.type].cargo) {
        u.hState = 'idle';
        u.hTile = null;
        u.unloadTimer = 0;
        u.retryTimer = 0;
      }
    }
    if (team === this.localTeam) this.emitSfx('ack');
  }

  private issueHarvest(ids: number[], team: Team): void {
    if (this.mode !== 'play') return;
    const harvesters = this.unitsForCommand(ids, team).filter((u) => u.type === 'harvester');
    if (!harvesters.length) return;
    for (const u of harvesters) {
      if (u.hState === 'unloading') continue;
      u.order = { type: 'idle' };
      u.path = [];
      u.hState = 'idle';
      u.hTile = null;
      u.refineryId = -1;
      u.retryTimer = 0;
    }
    if (team === this.localTeam) this.emitSfx('ack');
  }

  commandMove(tx: number, ty: number, attackMove = false): void {
    if (this.mode !== 'play') return;
    const units = this.getSelectedUnits();
    if (!units.length) return;
    const ids = units.map((u) => u.id);
    if (this.netMode === 'guest') {
      this.commandSender?.({ kind: attackMove ? 'attackMove' : 'move', ids, tx, ty });
      this.emitSfx('ack');
      return;
    }
    this.issueMove(ids, this.localTeam, tx, ty, attackMove);
  }

  executeAttackMove(tx: number, ty: number): void {
    if (!this.attackMoveTargeting) return;
    this.attackMoveTargeting = false;
    this.commandMove(tx, ty, true);
  }

  enterAttackMove(): boolean {
    if (this.mode !== 'play') return false;
    const hasCombat = this.getSelectedUnits().some((u) => u.type !== 'harvester');
    if (!hasCombat) { this.addAlert('Select combat units first.', 'warn'); return false; }
    this.placingType = null;
    this.strikeTargeting = false;
    this.attackMoveTargeting = true;
    return true;
  }

  commandAttack(targetId: number): void {
    if (this.mode !== 'play') return;
    const ref = this.findEntity(targetId);
    if (!ref) return;
    const units = this.getSelectedUnits().filter((u) => u.type !== 'harvester');
    if (!units.length) return;
    const ids = units.map((u) => u.id);
    if (this.netMode === 'guest') {
      this.commandSender?.({ kind: 'attack', ids, targetId });
      this.emitSfx('ack');
      return;
    }
    this.issueAttack(ids, this.localTeam, targetId);
  }

  commandStop(): void {
    if (this.mode !== 'play') return;
    const units = this.getSelectedUnits();
    if (!units.length) return;
    const ids = units.map((u) => u.id);
    if (this.netMode === 'guest') {
      this.commandSender?.({ kind: 'stop', ids });
      this.emitSfx('ack');
      return;
    }
    this.issueStop(ids, this.localTeam);
  }

  commandHarvest(): void {
    if (this.mode !== 'play') return;
    const harvesters = this.getSelectedUnits().filter((u) => u.type === 'harvester');
    if (!harvesters.length) return;
    const ids = harvesters.map((u) => u.id);
    if (this.netMode === 'guest') {
      this.commandSender?.({ kind: 'harvest', ids });
      this.emitSfx('ack');
      return;
    }
    this.issueHarvest(ids, this.localTeam);
  }

  private enqueueUnitForTeam(type: UnitTypeId, team: Team): boolean {
    if (this.mode !== 'play') return false;
    const def = UNITS[type];
    const reason = this.unitLockReason(type, team);
    if (reason) {
      if (team === this.localTeam) {
        this.addAlert(reason, 'warn');
        this.emitSfx('error');
      }
      return false;
    }
    this.credits[team] -= def.cost;
    this.queuesByTeam[team][def.category].push({ id: this.nextId++, type, remaining: def.buildTime, total: def.buildTime });
    if (team === this.localTeam) this.emitSfx('click');
    return true;
  }

  enqueueUnit(type: UnitTypeId): boolean {
    if (this.mode !== 'play') return false;
    if (this.netMode === 'guest') {
      this.commandSender?.({ kind: 'enqueue', type });
      this.emitSfx('click');
      return true;
    }
    return this.enqueueUnitForTeam(type, this.localTeam);
  }

  private cancelQueueForTeam(team: Team, cat: UnitCategory, id: number): void {
    const q = this.queuesByTeam[team][cat];
    const i = q.findIndex((x) => x.id === id);
    if (i < 0) return;
    const item = q[i];
    q.splice(i, 1);
    this.credits[team] += UNITS[item.type].cost;
    if (team === this.localTeam) this.emitSfx('click');
  }

  cancelQueueItem(cat: UnitCategory, id: number): void {
    if (this.mode !== 'play') return;
    if (this.netMode === 'guest') {
      this.commandSender?.({ kind: 'cancelQueue', cat, id });
      return;
    }
    this.cancelQueueForTeam(this.localTeam, cat, id);
  }

  beginPlacement(type: BuildingTypeId): boolean {
    if (this.mode !== 'play') return false;
    const def = BUILDINGS[type];
    if (!def.buildable) return false;
    const team = this.localTeam;
    const inc = this.getIncompleteBuilding(team);
    if (inc) {
      this.addAlert(`Construction bay busy: ${BUILDINGS[inc.type].name} ${Math.floor(inc.buildProgress * 100)}%`, 'warn');
      this.emitSfx('error');
      return false;
    }
    if (def.prereq && !this.hasBuilding(team, def.prereq)) {
      this.addAlert(`Requires ${BUILDINGS[def.prereq].name}`, 'warn');
      this.emitSfx('error');
      return false;
    }
    if (this.credits[team] < def.cost) {
      this.addAlert('Insufficient Aetherium', 'warn');
      this.emitSfx('error');
      return false;
    }
    this.placingType = type;
    this.attackMoveTargeting = false;
    this.strikeTargeting = false;
    return true;
  }

  private canPlaceOnEmpty(type: BuildingTypeId, tx: number, ty: number): boolean {
    const def = BUILDINGS[type];
    for (let y = ty; y < ty + def.h; y++) {
      for (let x = tx; x < tx + def.w; x++) {
        if (!this.map.inBounds(x, y)) return false;
        if (this.map.terrain[idx(x, y)] !== T_GROUND) return false;
        if (this.map.occ[idx(x, y)] !== 0) return false;
      }
    }
    return true;
  }

  canPlace(type: BuildingTypeId, tx: number, ty: number): boolean {
    if (!this.canPlaceOnEmpty(type, tx, ty)) return false;
    const def = BUILDINGS[type];
    for (const u of this.units) {
      if (u.dead) continue;
      const ux = Math.floor(u.x);
      const uy = Math.floor(u.y);
      if (ux >= tx && ux < tx + def.w && uy >= ty && uy < ty + def.h) return false;
    }
    return true;
  }

  cancelModes(): void {
    this.placingType = null;
    this.attackMoveTargeting = false;
    this.strikeTargeting = false;
  }

  private placeForTeam(type: BuildingTypeId, tx: number, ty: number, team: Team): boolean {
    if (this.mode !== 'play') return false;
    const def = BUILDINGS[type];
    if (!def || !def.buildable) return false;
    const local = team === this.localTeam;
    const inc = this.getIncompleteBuilding(team);
    if (inc) { if (local) { this.addAlert('Construction bay busy', 'warn'); this.emitSfx('error'); } return false; }
    if (this.credits[team] < def.cost) { if (local) { this.addAlert('Insufficient Aetherium', 'warn'); this.emitSfx('error'); } return false; }
    if (!this.canPlace(type, tx, ty)) {
      if (local) { this.addAlert('Invalid construction site', 'warn'); this.emitSfx('error'); }
      return false;
    }
    this.credits[team] -= def.cost;
    if (local) this.placingType = null;
    const b = this.addBuilding(team, type, tx, ty, false, true);
    const iso = tileToIso(b.tx + b.w / 2, b.ty + b.h / 2);
    this.spawnRing(iso.x, iso.y, 14, 60, COLORS[team].primary, 0.45);
    if (local) {
      this.emitSfx('place', b.tx + b.w / 2, b.ty + b.h / 2);
      this.addAlert(`Construction started: ${def.name}`, 'info', b.tx + b.w / 2, b.ty + b.h / 2);
    }
    this.computeVisionNow();
    return true;
  }

  tryPlaceAt(tx: number, ty: number): boolean {
    if (this.mode !== 'play' || !this.placingType) return false;
    const type = this.placingType;
    if (this.netMode === 'guest') {
      const def = BUILDINGS[type];
      const team = this.localTeam;
      if (this.getIncompleteBuilding(team)) { this.addAlert('Construction bay busy', 'warn'); this.emitSfx('error'); return false; }
      if (this.credits[team] < def.cost) { this.addAlert('Insufficient Aetherium', 'warn'); this.emitSfx('error'); return false; }
      if (!this.canPlace(type, tx, ty)) { this.addAlert('Invalid construction site', 'warn'); this.emitSfx('error'); return false; }
      this.placingType = null;
      this.commandSender?.({ kind: 'place', type, tx, ty });
      return true;
    }
    return this.placeForTeam(type, tx, ty, this.localTeam);
  }

  enterStrike(): boolean {
    if (this.mode !== 'play') return false;
    const info = this.strikeInfo();
    if (!info.ok) {
      this.addAlert(info.reason, 'warn');
      this.emitSfx('error');
      return false;
    }
    this.placingType = null;
    this.attackMoveTargeting = false;
    this.strikeTargeting = !this.strikeTargeting;
    return this.strikeTargeting;
  }

  private strikeForTeam(tx: number, ty: number, team: Team): boolean {
    if (this.mode !== 'play') return false;
    const info = this.strikeInfo(team);
    if (!info.ok) {
      if (team === this.localTeam) { this.addAlert(info.reason, 'warn'); this.emitSfx('error'); }
      return false;
    }
    const cx = clamp(tx, 1.5, MAP_W - 1.5);
    const cy = clamp(ty, 1.5, MAP_H - 1.5);
    this.strikeCooldowns[team] = STRIKE.cooldown;
    this.strikes.push({
      team, elapsed: 0, tx: cx, ty: cy, blastsLeft: STRIKE.blasts, nextBlast: 0.95, lastBlast: 0.95,
      seed: Math.random() * 6.28, dead: false,
    });
    this.statsByTeam[team].strikesUsed++;
    this.addAlert('Orbital strike inbound.', 'info', cx, cy);
    this.emitSfx('strikeLaunch', cx, cy);
    return true;
  }

  executeStrike(tx: number, ty: number): boolean {
    if (this.mode !== 'play' || !this.strikeTargeting) return false;
    this.strikeTargeting = false;
    if (this.netMode === 'guest') {
      this.commandSender?.({ kind: 'strike', tx, ty });
      return true;
    }
    return this.strikeForTeam(tx, ty, this.localTeam);
  }

  /** Executes a validated order from the remote commander. Host only. */
  applyNetCommand(team: Team, cmd: unknown): void {
    if (this.netMode !== 'host' || this.mode !== 'play' || !cmd || typeof cmd !== 'object') return;
    if (team === this.localTeam) return;
    const c = cmd as Record<string, unknown>;
    const ids = Array.isArray(c.ids) ? c.ids.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)) : [];
    const kind = c.kind;
    if (kind === 'move' || kind === 'attackMove') {
      if (typeof c.tx !== 'number' || typeof c.ty !== 'number' || !Number.isFinite(c.tx) || !Number.isFinite(c.ty)) return;
      this.issueMove(ids, team, clamp(c.tx, 0, MAP_W), clamp(c.ty, 0, MAP_H), kind === 'attackMove');
    } else if (kind === 'attack') {
      if (typeof c.targetId === 'number') this.issueAttack(ids, team, c.targetId);
    } else if (kind === 'stop') {
      this.issueStop(ids, team);
    } else if (kind === 'harvest') {
      this.issueHarvest(ids, team);
    } else if (kind === 'enqueue') {
      if (typeof c.type === 'string' && c.type in UNITS) this.enqueueUnitForTeam(c.type as UnitTypeId, team);
    } else if (kind === 'cancelQueue') {
      if ((c.cat === 'infantry' || c.cat === 'vehicle') && typeof c.id === 'number') this.cancelQueueForTeam(team, c.cat, c.id);
    } else if (kind === 'place') {
      if (typeof c.type === 'string' && c.type in BUILDINGS && typeof c.tx === 'number' && typeof c.ty === 'number') {
        this.placeForTeam(c.type as BuildingTypeId, Math.floor(c.tx), Math.floor(c.ty), team);
      }
    } else if (kind === 'rally') {
      if (typeof c.tx === 'number' && typeof c.ty === 'number' && Number.isFinite(c.tx) && Number.isFinite(c.ty)) {
        this.issueRally(ids, clamp(c.tx, 0.5, MAP_W - 0.5), clamp(c.ty, 0.5, MAP_H - 0.5), team);
      }
    } else if (kind === 'strike') {
      if (typeof c.tx === 'number' && typeof c.ty === 'number') this.strikeForTeam(c.tx, c.ty, team);
    }
  }

  /** Own production structures (Barracks / War Factory) in the current selection. */
  private selectedProductionBuildings(team: Team): Building[] {
    const out: Building[] = [];
    for (const id of this.selectedIds) {
      const ref = this.findEntity(id);
      if (ref && ref.kind === 'building' && ref.entity.team === team && (ref.entity.type === 'barracks' || ref.entity.type === 'factory')) out.push(ref.entity);
    }
    return out;
  }

  /** Sets the rally point of selected production structures. New combat units gather there. */
  commandRally(tx: number, ty: number): boolean {
    if (this.mode !== 'play') return false;
    const blds = this.selectedProductionBuildings(this.localTeam);
    if (!blds.length) return false;
    const cx = clamp(tx, 0.5, MAP_W - 0.5);
    const cy = clamp(ty, 0.5, MAP_H - 0.5);
    if (this.netMode === 'guest') {
      this.commandSender?.({ kind: 'rally', ids: blds.map((b) => b.id), tx: cx, ty: cy });
      return true;
    }
    this.issueRally(blds.map((b) => b.id), cx, cy, this.localTeam);
    return true;
  }

  private issueRally(ids: number[], tx: number, ty: number, team: Team): void {
    let any = false;
    for (const b of this.buildings) {
      if (b.dead || b.team !== team || (b.type !== 'barracks' && b.type !== 'factory')) continue;
      if (!ids.includes(b.id)) continue;
      b.hasRally = true;
      b.rallyTx = tx;
      b.rallyTy = ty;
      any = true;
      const iso = tileToIso(tx, ty);
      this.spawnRing(iso.x, iso.y, 10, 46, COLORS[team].primary, 0.45);
    }
    if (any) {
      const own = team === this.localTeam;
      if (own || this.netMode !== 'local') this.addAlert(own ? 'Rally point set — new units gather there' : 'Enemy rally point detected', own ? 'info' : 'warn', tx, ty);
    }
  }

  jumpTarget(): Vec | null {
    for (let i = this.alerts.length - 1; i >= 0; i--) {
      const a = this.alerts[i];
      if (a.x != null && a.y != null) return { x: a.x, y: a.y };
    }
    const hub = this.getPlayerHub();
    if (hub) return this.buildingCenter(hub);
    return null;
  }

  addAlert(text: string, tone: Alert['tone'] = 'info', x?: number, y?: number): void {
    const now = this.lastAlert;
    if (now && now.text === text && now.remaining > now.duration - 1.4) {
      now.remaining = now.duration;
      if (x != null) now.x = x;
      if (y != null) now.y = y;
      return;
    }
    const duration = tone === 'warn' || tone === 'bad' ? 5.4 : 4.6;
    const alert: Alert = { id: this.alertSeq++, text, tone, remaining: duration, duration, x, y };
    this.alerts.push(alert);
    if (this.alerts.length > 5) this.alerts.shift();
    this.lastAlert = alert;
  }

  emitSfx(name: string, x?: number, y?: number): void {
    if (this.mode !== 'play') return;
    this.sfxQueue.push({ name, x, y });
    if (this.sfxQueue.length > 80) this.sfxQueue.splice(0, this.sfxQueue.length - 80);
  }

  drainSfx(): SfxEvent[] {
    const out = this.sfxQueue;
    this.sfxQueue = [];
    return out;
  }

  // ---------------------------------------------------------------- networking snapshots

  /** Host: packs the full battle state for the guest. */
  createSnapshot(sfx: SfxEvent[] = []): PvpSnapshot {
    const queueCopy = (q: TeamQueues): TeamQueues => ({
      infantry: q.infantry.map((i) => ({ ...i })),
      vehicle: q.vehicle.map((i) => ({ ...i })),
    });
    return {
      time: +this.time.toFixed(2),
      mode: this.mode,
      nextId: this.nextId,
      credits: { player: Math.round(this.credits.player), enemy: Math.round(this.credits.enemy) },
      power: { player: { ...this.power.player }, enemy: { ...this.power.enemy } },
      stats: { player: { ...this.statsByTeam.player }, enemy: { ...this.statsByTeam.enemy } },
      queues: { player: queueCopy(this.queuesByTeam.player), enemy: queueCopy(this.queuesByTeam.enemy) },
      strikeCooldowns: { ...this.strikeCooldowns },
      enemyInitialBuildings: this.enemyInitialBuildings,
      crystals: this.map.crystalList.map((c) => [idx(c.tx, c.ty), Math.round(c.amount)]),
      units: this.units.filter((u) => !u.dead).map((u) => ({
        id: u.id, team: u.team, type: u.type, x: +u.x.toFixed(3), y: +u.y.toFixed(3), hp: Math.round(u.hp), maxHp: u.maxHp,
        facing: +u.facing.toFixed(3), turretFacing: +u.turretFacing.toFixed(3), flip: u.flip,
        hitFlash: +u.hitFlash.toFixed(2), recoil: +u.recoil.toFixed(2), walking: u.walking,
        hState: u.hState, hTile: u.hTile, refineryId: u.refineryId, cargo: Math.round(u.cargo), unloadTimer: +u.unloadTimer.toFixed(2),
      })),
      buildings: this.buildings.filter((b) => !b.dead).map((b) => ({
        id: b.id, team: b.team, type: b.type, tx: b.tx, ty: b.ty, w: b.w, h: b.h, hp: Math.round(b.hp), maxHp: b.maxHp,
        complete: b.complete, buildProgress: +b.buildProgress.toFixed(3), turretAngle: +b.turretAngle.toFixed(3), hitFlash: +b.hitFlash.toFixed(2),
        dockTx: b.dockTx, dockTy: b.dockTy, hasRally: b.hasRally, rallyTx: +b.rallyTx.toFixed(2), rallyTy: +b.rallyTy.toFixed(2),
      })),
      projectiles: this.projectiles.map((p) => ({ ...p })),
      ballistics: this.ballistics.map((b) => ({ ...b })),
      tracers: this.tracers.slice(-24).map((t) => ({ ...t })),
      particles: this.particles.slice(-160).map((p) => ({ ...p })),
      strikes: this.strikes.map((s) => ({ ...s })),
      alerts: this.alerts.map((a) => ({ ...a })),
      sfx: sfx.map((e) => ({ ...e })),
    };
  }

  /** Guest: replaces local display state with the host's latest snapshot. */
  applySnapshot(snap: PvpSnapshot): void {
    if (this.netMode !== 'guest' || !snap) return;
    this.time = snap.time;
    this.nextId = snap.nextId;
    this.credits = { player: snap.credits.player, enemy: snap.credits.enemy };
    this.power = { player: { ...snap.power.player }, enemy: { ...snap.power.enemy } };
    this.statsByTeam = { player: { ...snap.stats.player }, enemy: { ...snap.stats.enemy } };
    this.queuesByTeam = {
      player: { infantry: snap.queues.player.infantry.map((x) => ({ ...x })), vehicle: snap.queues.player.vehicle.map((x) => ({ ...x })) },
      enemy: { infantry: snap.queues.enemy.infantry.map((x) => ({ ...x })), vehicle: snap.queues.enemy.vehicle.map((x) => ({ ...x })) },
    };
    this.strikeCooldowns = { ...snap.strikeCooldowns };
    this.enemyInitialBuildings = snap.enemyInitialBuildings;
    for (const [i, amount] of snap.crystals) {
      const node = this.map.crystal.get(i);
      if (node) node.amount = amount;
    }
    // Buildings are authoritative; rebuild the occupancy grid from them.
    this.buildings = snap.buildings.map((b) => ({
      ...b, buildTime: BUILDINGS[b.type].buildTime, cooldown: 0, targetId: 0, scanTimer: 0, dead: false, smokeTimer: 0,
      hasRally: b.hasRally === true, rallyTx: b.rallyTx ?? b.tx + b.w / 2, rallyTy: b.rallyTy ?? b.ty + b.h + 1.4,
    }));
    this.idIndex = null;
    this.map.occ.fill(0);
    for (const b of this.buildings) this.map.setOcc(b.tx, b.ty, b.w, b.h, b.id);
    // Units: reuse existing objects so movement can be smoothed between snapshots.
    const prevById = new Map(this.units.map((u) => [u.id, u]));
    const nextUnits: Unit[] = [];
    for (const su of snap.units) {
      const prev = prevById.get(su.id);
      if (prev) {
        prev.team = su.team; prev.type = su.type; prev.hp = su.hp; prev.maxHp = su.maxHp;
        prev.facing = su.facing; prev.turretFacing = su.turretFacing; prev.flip = su.flip;
        prev.hitFlash = su.hitFlash; prev.recoil = su.recoil; prev.walking = su.walking;
        prev.hState = su.hState; prev.hTile = su.hTile; prev.refineryId = su.refineryId; prev.cargo = su.cargo; prev.unloadTimer = su.unloadTimer;
        this.netGoals.set(su.id, { x: su.x, y: su.y });
        nextUnits.push(prev);
      } else {
        const nu: Unit = {
          id: su.id, team: su.team, type: su.type, x: su.x, y: su.y, hp: su.hp, maxHp: su.maxHp,
          facing: su.facing, turretFacing: su.turretFacing, flip: su.flip, cooldown: 0, scanTimer: 0, repathTimer: 0,
          path: [], order: { type: 'idle' }, dead: false, hitFlash: su.hitFlash, recoil: su.recoil, walking: su.walking,
          dustTimer: 0, hState: su.hState, hTile: su.hTile, refineryId: su.refineryId, unloadTimer: su.unloadTimer,
          cargo: su.cargo, retryTimer: 0,
        };
        nextUnits.push(nu);
        this.netGoals.set(su.id, { x: su.x, y: su.y });
      }
    }
    this.units = nextUnits;
    const liveIds = new Set(nextUnits.map((u) => u.id));
    for (const id of [...this.netGoals.keys()]) if (!liveIds.has(id)) this.netGoals.delete(id);
    this.projectiles = snap.projectiles.map((p) => ({ ...p }));
    this.ballistics = snap.ballistics.map((b) => ({ ...b }));
    this.tracers = snap.tracers.map((t) => ({ ...t }));
    this.particles = snap.particles.map((p) => ({ ...p }));
    this.strikes = snap.strikes.map((s) => ({ ...s }));
    this.alerts = snap.alerts.map((a) => ({ ...a }));
    this.lastAlert = null;
    for (const ev of snap.sfx) this.sfxQueue.push(ev);
    // Host results are from the host's view; flip them for the guest.
    this.mode = snap.mode === 'won' ? 'lost' : snap.mode === 'lost' ? 'won' : snap.mode;
    if (this.mode !== 'play') {
      this.placingType = null;
      this.attackMoveTargeting = false;
      this.strikeTargeting = false;
    }
    for (const id of [...this.selectedIds]) if (!this.findEntity(id)) this.selectedIds.delete(id);
    this.computeVisionNow();
  }

  /** Guest: visual-only tick between snapshots. */
  private tickGuest(dt: number): void {
    const k = Math.min(1, dt * 16);
    for (const u of this.units) {
      const goal = this.netGoals.get(u.id);
      if (goal) {
        const dx = goal.x - u.x;
        const dy = goal.y - u.y;
        const d = Math.hypot(dx, dy);
        if (d > 2.2) { u.x = goal.x; u.y = goal.y; }
        else if (d > 0.001) { u.x += dx * k; u.y += dy * k; }
      }
      if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt * 4);
      if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * 8);
    }
    for (const b of this.buildings) if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 4);
    this.visionTimer -= dt;
    if (this.visionTimer <= 0) this.computeVisionNow();
    this.updateEffects(dt);
    this.updateAlerts(dt);
    this.pruneSelection();
  }

  // ---------------------------------------------------------------- main tick

  tick(dtRaw: number): void {
    const dt = Math.min(0.05, Math.max(0, dtRaw));
    if (dt <= 0) return;
    if (this.netMode === 'guest') {
      this.tickGuest(dt);
      return;
    }
    if (this.mode === 'won' || this.mode === 'lost') {
      this.updateEffects(dt);
      this.updateAlerts(dt);
      return;
    }
    this.time += dt;
    if (this.mode === 'play') {
      this.strikeCooldowns.player = Math.max(0, this.strikeCooldowns.player - dt);
      this.strikeCooldowns.enemy = Math.max(0, this.strikeCooldowns.enemy - dt);
      if (this.strikeTargeting && !this.hasBuilding(this.localTeam, 'radar')) this.strikeTargeting = false;
      this.updateTeamProduction('player', dt);
      if (this.netMode === 'local') {
        this.updateAI(dt);
      } else {
        // Online 1v1: both sides are human-controlled, so both use production queues.
        this.updateTeamProduction('enemy', dt);
      }
    }
    this.updateBuildings(dt);
    this.visionTimer -= dt;
    if (this.visionTimer <= 0) this.computeVisionNow();
    this.updateUnits(dt);
    this.separateUnits();
    this.updateProjectiles(dt);
    this.updateBallistics(dt);
    this.updateStrikes(dt);
    this.updateEffects(dt);
    this.cleanupDead();
    this.pruneSelection();
    this.updateAlerts(dt);
    if (this.mode === 'play') this.checkEnd();
  }

  private computeVisionNow(): void {
    this.visionTimer = 0.22;
    const sources: { x: number; y: number; radius: number }[] = [];
    const team = this.localTeam;
    for (const b of this.buildings) {
      if (b.team !== team || b.dead) continue;
      const def = BUILDINGS[b.type];
      sources.push({ x: b.tx + b.w / 2, y: b.ty + b.h / 2, radius: b.complete ? def.sight : Math.min(4, def.sight) });
    }
    for (const u of this.units) {
      if (u.team !== team || u.dead) continue;
      sources.push({ x: u.x, y: u.y, radius: UNITS[u.type].sight });
    }
    this.map.computeVision(sources);
  }

  // ---------------------------------------------------------------- production

  private getExitPos(b: Building): PassablePos {
    const def = BUILDINGS[b.type];
    const tx = b.tx + def.w / 2;
    const ty = b.ty + def.h + 0.45;
    const np = this.map.nearestPassable(tx, ty, 9);
    return np ?? { x: b.dockTx + 0.5, y: b.dockTy + 0.5, tx: b.dockTx, ty: b.dockTy };
  }

  private updateTeamProduction(team: Team, dt: number): void {
    for (const cat of ['infantry', 'vehicle'] as UnitCategory[]) {
      const q = this.queuesByTeam[team][cat];
      const item = q[0];
      if (!item) continue;
      const producer = this.getBuilding(team, UNIT_PRODUCER[cat], true);
      if (!producer) continue;
      const speed = this.power[team].low ? 0.55 : 1;
      item.remaining -= dt * speed;
      if (item.remaining <= 0) {
        q.shift();
        const def = UNITS[item.type];
        const exit = this.getExitPos(producer);
        const u = this.spawnUnit(team, item.type, exit.x, exit.y, team === 'enemy' ? 2.5 : -0.5);
        this.statsByTeam[team].unitsBuilt++;
        if (item.type !== 'harvester') {
          const rally = producer.hasRally ? this.map.nearestPassable(producer.rallyTx, producer.rallyTy, 6) : null;
          if (rally) {
            this.setOrderMove(u, rally.x, rally.y, 'move');
          } else {
            const ang = (u.id * 2.39996) % 6.28;
            const dest = this.map.nearestPassable(exit.x + Math.cos(ang) * 1.3, exit.y + 0.9 + Math.abs(Math.sin(ang)) * 0.8, 5);
            if (dest) this.setOrderMove(u, dest.x, dest.y, 'move');
            else u.order = { type: 'idle' };
          }
        }
        if (team === this.localTeam) this.emitSfx('ready', exit.x, exit.y);
        if (team === this.localTeam || this.netMode !== 'local') {
          const fac = this.netMode === 'local' ? '' : team === 'player' ? 'Vanguard ' : 'Crimson ';
          this.addAlert(`${fac}${def.name} deployed`, team === this.localTeam ? 'good' : 'info', exit.x, exit.y);
        }
      }
    }
  }

  // ---------------------------------------------------------------- AI

  private updateAI(dt: number): void {
    const diff = DIFFICULTIES[this.difficulty];
    const enemyHasAny = this.buildings.some((b) => b.team === 'enemy' && !b.dead);
    if (!enemyHasAny) return;
    this.credits.enemy += diff.trickle * dt;

    this.ai.prodTimer -= dt;
    if (this.ai.prodTimer <= 0) {
      const delay = this.aiTryProduce();
      this.ai.prodTimer = delay > 0 ? delay : 1.7;
    }

    this.ai.waveTimer -= dt;
    if (this.ai.waveTimer <= 0) {
      const extra = Math.min(2, Math.floor(this.time / 240));
      const sent = this.aiLaunchWave(diff.waveSize + extra);
      this.ai.waveTimer = sent ? diff.waveInterval * (0.92 + Math.random() * 0.16) : 6;
    }
  }

  private aiTryProduce(): number {
    const diff = DIFFICULTIES[this.difficulty];
    const barracks = this.getBuilding('enemy', 'barracks', true);
    const factory = this.getBuilding('enemy', 'factory', true);
    if (!barracks && !factory) return 0;
    const hasRadar = this.hasBuilding('enemy', 'radar', true);
    const combatCount = this.units.filter((u) => u.team === 'enemy' && u.type !== 'harvester' && !u.dead).length;
    if (combatCount >= diff.aiCap) return 0;
    const harvesterCount = this.units.filter((u) => u.team === 'enemy' && u.type === 'harvester' && !u.dead).length;

    type Choice = { type: UnitTypeId; weight: number };
    let chosen: UnitTypeId | null = null;

    if (factory && harvesterCount < 2 && this.credits.enemy >= UNITS.harvester.cost) {
      chosen = 'harvester';
    } else {
      const choices: Choice[] = [];
      if (factory) {
        if (this.credits.enemy >= UNITS.titan.cost) choices.push({ type: 'titan', weight: 4.2 });
        if (this.credits.enemy >= UNITS.buggy.cost) choices.push({ type: 'buggy', weight: 2.0 });
        if (hasRadar && this.time > 150 && this.credits.enemy >= UNITS.juggernaut.cost) choices.push({ type: 'juggernaut', weight: 1.2 });
      }
      if (barracks) {
        if (this.credits.enemy >= UNITS.rocketeer.cost) choices.push({ type: 'rocketeer', weight: 3.0 });
        if (this.credits.enemy >= UNITS.grenadier.cost) choices.push({ type: 'grenadier', weight: 1.8 });
        if (this.credits.enemy >= UNITS.rifleman.cost) choices.push({ type: 'rifleman', weight: 2.2 });
      }
      if (!choices.length) return 0;
      let total = 0;
      for (const c of choices) total += c.weight;
      let roll = Math.random() * total;
      for (const c of choices) {
        roll -= c.weight;
        if (roll <= 0) { chosen = c.type; break; }
      }
      if (!chosen) chosen = choices[choices.length - 1].type;
    }
    const def = UNITS[chosen];
    const producer = def.category === 'infantry' ? barracks : factory;
    if (!producer) return 0;
    this.credits.enemy -= def.cost;
    const exit = this.getExitPos(producer);
    const u = this.spawnUnit('enemy', chosen, exit.x, exit.y, 2.5);
    if (chosen !== 'harvester') {
      const ang = (u.id * 2.39996) % 6.28;
      const dest = this.map.nearestPassable(34.5 + Math.cos(ang) * 1.9, 16.2 + Math.abs(Math.sin(ang)) * 1.0, 6);
      if (dest) this.setOrderMove(u, dest.x, dest.y, 'move');
      else u.order = { type: 'idle' };
    }
    // Heavier units take longer to roll off the Dominion line.
    const cadence = Math.max(diff.aiProdInterval, def.buildTime * diff.aiProdSpeed);
    return cadence * (0.92 + Math.random() * 0.16);
  }

  private aiLaunchWave(maxCount: number): boolean {
    const hub = this.getBuilding('enemy', 'hub');
    const origin = hub ? this.buildingCenter(hub) : { x: 37, y: 14 };
    const idle = this.units.filter((u) => u.team === 'enemy' && u.type !== 'harvester' && !u.dead && u.order.type === 'idle'
      && Math.hypot(u.x - origin.x, u.y - origin.y) < 18);
    if (!idle.length) return false;
    const rally = { x: 34.5, y: 16.5 };
    idle.sort((a, b) => Math.hypot(a.x - rally.x, a.y - rally.y) - Math.hypot(b.x - rally.x, b.y - rally.y));
    const count = Math.min(maxCount, idle.length);
    if (count < 1) return false;
    // If a large force has gathered, keep a small garrison on higher difficulty.
    if (idle.length > maxCount + 2 && count < 2) return false;
    const wave = idle.slice(0, count);

    const targets = this.buildings.filter((b) => b.team === 'player' && !b.dead);
    if (!targets.length) return false;
    const priority: Record<BuildingTypeId, number> = { hub: 1.2, refinery: 3.0, factory: 3.0, barracks: 2.4, power: 2.0, radar: 2.2, turret: 0.8 };
    let best: Building = targets[0];
    let bestScore = Infinity;
    for (const b of targets) {
      const c = this.buildingCenter(b);
      const score = Math.hypot(c.x - origin.x, c.y - origin.y) - priority[b.type] + Math.random() * 4.5;
      if (score < bestScore) { bestScore = score; best = b; }
    }
    const tc = this.buildingCenter(best);
    const dests = this.formation(tc.x, tc.y, wave.length);
    wave.forEach((u, i) => {
      const d = dests[i];
      if (!this.setOrderMove(u, d.x, d.y, 'attackMove')) {
        // fallback: aim near the target's nearest passable tile
        const np = this.map.nearestPassable(tc.x, tc.y, 10);
        if (np) this.setOrderMove(u, np.x, np.y, 'attackMove');
      }
    });
    this.ai.wavesLaunched++;
    const first = wave[0];
    this.addAlert('Crimson strike force inbound!', 'warn', first.x, first.y);
    this.emitSfx('alert', first.x, first.y);
    return true;
  }

  // ---------------------------------------------------------------- buildings

  private updateBuildings(dt: number): void {
    for (const b of [...this.buildings]) {
      if (b.dead) continue;
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 4);
      const def = BUILDINGS[b.type];
      if (!b.complete) {
        const speed = this.power[b.team].low ? 0.55 : 1;
        b.buildProgress += (dt * speed) / Math.max(0.1, b.buildTime);
        if (b.buildProgress >= 1) {
          b.buildProgress = 1;
          b.complete = true;
          this.onBuildingComplete(b);
        }
        continue;
      }
      b.cooldown = Math.max(0, b.cooldown - dt);
      if (def.weapon) this.updateTurret(b, def, dt);
      const ratio = b.hp / b.maxHp;
      if (ratio < 0.5) {
        b.smokeTimer -= dt;
        if (b.smokeTimer <= 0) {
          b.smokeTimer = ratio < 0.25 ? 0.12 : 0.3;
          const iso = tileToIso(b.tx + b.w / 2, b.ty + b.h / 2);
          this.spawnSmoke(iso.x + (Math.random() - 0.5) * 28, iso.y - def.barHeight * 0.45, ratio < 0.25 ? 1.1 : 0.85);
          if (ratio < 0.25) this.spawnFire(iso.x + (Math.random() - 0.5) * 22, iso.y - def.barHeight * 0.4, 0.8);
        }
      }
    }
  }

  private updateTurret(b: Building, def: BuildingDef, dt: number): void {
    const weapon = def.weapon!;
    const bc = this.buildingCenter(b);
    let ref = b.targetId ? this.findEntity(b.targetId) : null;
    if (ref) {
      const valid = !ref.entity.dead && (b.team === 'enemy' || this.isEntityVisible(ref.entity));
      const dist = this.distanceToTarget(bc.x, bc.y, ref.entity);
      if (!valid || dist > weapon.range + 0.15) { ref = null; b.targetId = 0; }
    }
    if (!ref) {
      b.scanTimer -= dt;
      if (b.scanTimer <= 0) {
        b.scanTimer = 0.28;
        ref = this.acquireTargetAt(b.team, bc.x, bc.y, weapon.range, b.team !== 'enemy' || this.netMode !== 'local');
        if (ref) b.targetId = ref.id;
      }
    }
    if (!ref) {
      b.turretAngle += dt * 0.22;
      return;
    }
    const tp = this.targetCenter(ref.entity);
    const want = Math.atan2(tp.y - bc.y, tp.x - bc.x);
    b.turretAngle = turnToward(b.turretAngle, want, dt * 6.5);
    const dist = this.distanceToTarget(bc.x, bc.y, ref.entity);
    if (dist <= weapon.range + 0.1 && b.cooldown <= 0) {
      const diff = Math.abs(((want - b.turretAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff < 0.28) {
        b.cooldown = weapon.cooldown * (this.power[b.team].low ? 1.3 : 1);
        this.fireWeapon({
          team: b.team, x: bc.x, y: bc.y, sourceId: b.id, sourceType: b.type,
          damage: weapon.damage, damageType: weapon.damageType, splash: weapon.splash, projSpeed: weapon.projSpeed,
          flashColor: COLORS[b.team].primary,
        }, ref.entity, b.h);
      }
    }
  }

  // ---------------------------------------------------------------- targeting helpers

  private targetCenter(e: Unit | Building): Vec {
    if ('x' in e) return { x: e.x, y: e.y };
    return { x: e.tx + e.w / 2, y: e.ty + e.h / 2 };
  }

  private distanceToTarget(x: number, y: number, e: Unit | Building): number {
    if ('x' in e) return Math.hypot(x - e.x, y - e.y) - 0.08;
    const dx = Math.max(e.tx - x, 0, x - (e.tx + e.w));
    const dy = Math.max(e.ty - y, 0, y - (e.ty + e.h));
    return Math.hypot(dx, dy);
  }

  private refOf(e: Unit | Building): EntityRef {
    return 'x' in e ? { kind: 'unit', id: e.id, entity: e } : { kind: 'building', id: e.id, entity: e };
  }

  private acquireTargetAt(team: Team, x: number, y: number, radius: number, requireVis: boolean): EntityRef | null {
    let best: EntityRef | null = null;
    let bestD = Infinity;
    for (const u of this.units) {
      if (u.dead || u.team === team) continue;
      if (requireVis && !this.isEntityVisible(u)) continue;
      const d = this.distanceToTarget(x, y, u);
      if (d <= radius && d < bestD) { bestD = d; best = { kind: 'unit', id: u.id, entity: u }; }
    }
    for (const b of this.buildings) {
      if (b.dead || b.team === team) continue;
      if (requireVis && !this.isEntityVisible(b)) continue;
      const d = this.distanceToTarget(x, y, b);
      if (d <= radius && d < bestD) { bestD = d; best = { kind: 'building', id: b.id, entity: b }; }
    }
    return best;
  }

  private chaseGoal(u: Unit, target: Unit | Building): Vec {
    if ('x' in target) {
      const np = this.map.nearestPassable(target.x, target.y, 4);
      return np ? { x: np.x, y: np.y } : { x: target.x, y: target.y };
    }
    // Pick the passable perimeter tile nearest the attacker.
    let best: Vec | null = null;
    let bestD = Infinity;
    for (let ty = target.ty - 1; ty <= target.ty + target.h; ty++) {
      for (let tx = target.tx - 1; tx <= target.tx + target.w; tx++) {
        const inside = tx >= target.tx && tx < target.tx + target.w && ty >= target.ty && ty < target.ty + target.h;
        if (inside) continue;
        if (this.map.blockedAt(tx, ty)) continue;
        const px = tx + 0.5;
        const py = ty + 0.5;
        const d = (px - u.x) ** 2 + (py - u.y) ** 2;
        if (d < bestD) { bestD = d; best = { x: px, y: py }; }
      }
    }
    return best ?? this.buildingCenter(target);
  }

  // ---------------------------------------------------------------- units

  private updateUnits(dt: number): void {
    const units = this.units;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.dead) continue;
      u.walking = false;
      u.hitFlash = Math.max(0, u.hitFlash - dt * 4);
      u.recoil = Math.max(0, u.recoil - dt * 5);
      u.cooldown = Math.max(0, u.cooldown - dt);
      const def = UNITS[u.type];
      if (def.cargo) {
        this.updateHarvester(u, def, dt);
        continue;
      }
      this.updateCombatUnit(u, def, dt);
      // Smoke from badly damaged units.
      const ratio = u.hp / u.maxHp;
      if (ratio < 0.4) {
        u.dustTimer -= dt * 0.25;
        if (u.dustTimer <= 0) {
          u.dustTimer = 0.22;
          const iso = tileToIso(u.x, u.y);
          this.spawnSmoke(iso.x + (Math.random() - 0.5) * 8, iso.y - 12, 0.45);
        }
      }
    }
  }

  private updateCombatUnit(u: Unit, def: UnitDef, dt: number): void {
    const order = u.order;
    const targetRef = order.type === 'attack' ? this.findEntity(order.targetId) : null;
    const validTarget = targetRef && !targetRef.entity.dead && (u.team === 'enemy' || this.isEntityVisible(targetRef.entity));

    switch (order.type) {
      case 'idle': {
        if (u.path.length) u.path = [];
        u.scanTimer -= dt;
        if (u.scanTimer <= 0) {
          u.scanTimer = 0.28 + Math.random() * 0.12;
          const found = this.acquireTargetAt(u.team, u.x, u.y, def.range + 1.7, u.team !== 'enemy' || this.netMode !== 'local');
          if (found) u.order = { type: 'attack', targetId: found.id };
        }
        break;
      }
      case 'move': {
        if (this.followMove(u, def, dt)) u.order = { type: 'idle' };
        break;
      }
      case 'attackMove': {
        u.scanTimer -= dt;
        if (u.scanTimer <= 0) {
          u.scanTimer = 0.24 + Math.random() * 0.1;
          const found = this.acquireTargetAt(u.team, u.x, u.y, def.range + 3.6, u.team !== 'enemy' || this.netMode !== 'local');
          if (found) {
            u.order = { type: 'attack', targetId: found.id, resumeX: order.gx, resumeY: order.gy };
            u.repathTimer = 0;
            break;
          }
        }
        if (this.followMove(u, def, dt)) u.order = { type: 'idle' };
        break;
      }
      case 'attack': {
        if (!validTarget || !targetRef) {
          if (order.resumeX != null && order.resumeY != null) {
            this.setOrderMove(u, order.resumeX + 0.5, order.resumeY + 0.5, 'attackMove');
          } else {
            u.order = { type: 'idle' };
            u.path = [];
          }
          break;
        }
        const target = targetRef.entity;
        const tp = this.targetCenter(target);
        if (def.turret) u.turretFacing = Math.atan2(tp.y - u.y, tp.x - u.x);
        const dist = this.distanceToTarget(u.x, u.y, target);
        if (dist <= def.range + 0.08) {
          u.path = [];
          const ang = Math.atan2(tp.y - u.y, tp.x - u.x);
          u.facing = ang;
          if (!def.turret) u.turretFacing = ang;
          if (u.cooldown <= 0) this.fireUnitWeapon(u, def, target);
        } else {
          u.repathTimer -= dt;
          if (u.repathTimer <= 0 || u.path.length === 0) {
            u.repathTimer = 0.45 + Math.random() * 0.2;
            const goal = this.chaseGoal(u, target);
            const p = this.map.findPath(u.x, u.y, goal.x, goal.y);
            if (p) u.path = p;
            else { u.order = { type: 'idle' }; u.path = []; break; }
          }
          this.followPath(u, def, dt);
          if (def.turret) u.turretFacing = Math.atan2(tp.y - u.y, tp.x - u.x);
        }
        break;
      }
    }
  }

  private updateFlip(u: Unit): void {
    const sdx = Math.cos(u.facing) - Math.sin(u.facing);
    if (sdx > 0.25) u.flip = 1;
    else if (sdx < -0.25) u.flip = -1;
  }

  private followPath(u: Unit, def: UnitDef, dt: number): boolean {
    if (!u.path.length) return true;
    const nxt = u.path[0];
    if (this.map.blockedAt(Math.floor(nxt.x), Math.floor(nxt.y))) {
      u.path = [];
      return true;
    }
    let remaining = def.speed * dt;
    let moved = false;
    while (remaining > 0 && u.path.length) {
      const wp = u.path[0];
      const dx = wp.x - u.x;
      const dy = wp.y - u.y;
      const d = Math.hypot(dx, dy);
      if (d < 1e-5) { u.path.shift(); continue; }
      if (d <= remaining) {
        u.x = wp.x; u.y = wp.y; remaining -= d; u.path.shift(); moved = true;
        if (u.path.length) u.facing = Math.atan2(u.path[0].y - u.y, u.path[0].x - u.x);
      } else {
        const t = remaining / d;
        u.x += dx * t; u.y += dy * t; remaining = 0; moved = true;
        u.facing = Math.atan2(dy, dx);
      }
    }
    if (moved) {
      u.walking = true;
      this.updateFlip(u);
      u.x = clamp(u.x, 0.3, MAP_W - 0.3);
      u.y = clamp(u.y, 0.3, MAP_H - 0.3);
      if (def.category === 'vehicle') {
        u.dustTimer -= dt;
        if (u.dustTimer <= 0) {
          u.dustTimer = u.type === 'buggy' ? 0.1 : 0.17;
          const iso = tileToIso(u.x - Math.cos(u.facing) * 0.35, u.y - Math.sin(u.facing) * 0.35);
          this.spawnDust(iso.x, iso.y + 2, u.type === 'harvester' ? 0.9 : 0.7);
        }
      }
    }
    return u.path.length === 0;
  }

  private followMove(u: Unit, def: UnitDef, dt: number): boolean {
    const o = u.order;
    if (o.type !== 'move' && o.type !== 'attackMove') return true;
    const gx = o.gx + 0.5;
    const gy = o.gy + 0.5;
    if (u.path.length === 0) {
      if (Math.hypot(gx - u.x, gy - u.y) < 0.22) return true;
      u.repathTimer -= dt;
      if (u.repathTimer <= 0) {
        u.repathTimer = 0.45;
        const p = this.map.findPath(u.x, u.y, gx, gy);
        if (p) u.path = p;
      }
      return false;
    }
    this.followPath(u, def, dt);
    if (u.path.length === 0) {
      return Math.hypot(gx - u.x, gy - u.y) < 0.3;
    }
    return false;
  }

  private fireUnitWeapon(u: Unit, def: UnitDef, target: Unit | Building): void {
    u.cooldown = def.cooldown * (this.power[u.team].low ? 1.25 : 1);
    u.recoil = 1;
    const src: AttackSource = {
      team: u.team, x: u.x, y: u.y, sourceId: u.id, sourceType: u.type,
      damage: def.damage, damageType: def.damageType, splash: def.splash, projSpeed: def.projSpeed,
      flashColor: def.damageType === 'bullet' ? '#ffd58a' : '#bfefff',
    };
    const height = def.category === 'infantry' ? 14 : def.id === 'juggernaut' ? 24 : 16;
    this.fireWeapon(src, target, height);
    if (def.damageType === 'bullet') {
      if (u.type === 'rifleman') this.emitSfx('rifle', u.x, u.y);
      else if (u.type === 'buggy') this.emitSfx('mg', u.x, u.y);
    }
  }

  private fireWeapon(src: AttackSource, target: Unit | Building, zHeight = 16): void {
    const tp = this.targetCenter(target);
    const dx = tp.x - src.x;
    const dy = tp.y - src.y;
    const len = Math.hypot(dx, dy) || 1;
    const off = Math.min(0.62, len * 0.35);
    const mx = src.x + (dx / len) * off;
    const my = src.y + (dy / len) * off;
    const muzzle = tileToIso(mx, my);
    this.spawnFlash(muzzle.x, muzzle.y - zHeight, 0.8, src.flashColor ?? '#ffd58a');

    if (src.damageType === 'bullet' || src.damageType === 'pulse') {
      this.applyDamage(target, src.damage, src.damageType, src.team, src.sourceId);
      const tIso = this.targetCenterIso(target);
      const spread = src.damageType === 'pulse' ? 1.5 : 5;
      this.tracers.push({
        x1: muzzle.x, y1: muzzle.y - zHeight,
        x2: tIso.x + (Math.random() - 0.5) * spread * 2, y2: tIso.y - 8 + (Math.random() - 0.5) * spread,
        life: src.damageType === 'pulse' ? 0.16 : 0.09, maxLife: src.damageType === 'pulse' ? 0.16 : 0.09,
        width: src.damageType === 'pulse' ? 2.6 : 1.3,
        color: src.damageType === 'pulse' ? COLORS[src.team].primary : src.team === 'player' ? '#ffe3a3' : '#ffc59b',
      });
      this.spawnSpark(tIso.x, tIso.y - 10, src.damageType === 'pulse' ? 1.1 : 0.6);
      if (src.damageType === 'pulse') {
        this.emitSfx('pulse', src.x, src.y);
        this.spawnRing(tIso.x, tIso.y, 3, 16, COLORS[src.team].primary, 0.18);
      }
      return;
    }

    if (src.damageType === 'rocket' || src.damageType === 'shell') {
      const kind = src.damageType;
      const speed = src.projSpeed ?? (kind === 'rocket' ? 7.8 : 12);
      this.projectiles.push({
        kind, team: src.team, x: mx, y: my, tx: tp.x, ty: tp.y, targetId: target.id,
        speed, damage: src.damage, damageType: src.damageType, splash: src.splash ?? 0,
        sourceId: src.sourceId, sourceType: src.sourceType, life: 6, trailTimer: 0,
      });
      this.spawnSmoke(muzzle.x, muzzle.y - zHeight, 0.42);
      this.emitSfx(kind === 'rocket' ? 'rocket' : 'cannon', src.x, src.y);
      return;
    }

    // Lobbed grenade / artillery shell.
    const kind = src.damageType === 'artillery' ? 'artillery' : 'grenade';
    const dist = len;
    const duration = kind === 'artillery'
      ? clamp(0.95 + dist * 0.16, 1.25, 2.5)
      : clamp(0.46 + dist * 0.11, 0.55, 1.25);
    const height = kind === 'artillery' ? 46 + Math.min(86, dist * 8.5) : 24 + Math.min(34, dist * 4.5);
    this.ballistics.push({
      team: src.team, kind, x0: mx, y0: my, x1: tp.x, y1: tp.y, t: 0, duration, height,
      damage: src.damage, damageType: src.damageType, splash: src.splash ?? 1.2,
      sourceId: src.sourceId, sourceType: src.sourceType,
    });
    this.emitSfx(kind === 'artillery' ? 'artilleryLaunch' : 'launch', src.x, src.y);
  }

  private targetCenterIso(e: Unit | Building): Vec {
    if ('x' in e) return tileToIso(e.x, e.y);
    return tileToIso(e.tx + e.w / 2, e.ty + e.h / 2);
  }

  // ---------------------------------------------------------------- harvesters

  private findNearestRefinery(u: Unit): Building | null {
    let best: Building | null = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (b.team !== u.team || b.type !== 'refinery' || !b.complete || b.dead) continue;
      const d = Math.hypot(b.dockTx + 0.5 - u.x, b.dockTy + 0.5 - u.y);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  }

  private sendHarvesterToField(u: Unit, tx: number, ty: number): void {
    const p = this.map.findPath(u.x, u.y, tx + 0.5, ty + 0.5);
    if (!p) { this.addAlert('No route to crystal field.', 'warn'); return; }
    u.order = { type: 'idle' };
    u.path = p;
    u.hState = 'movingField';
    u.hTile = idx(tx, ty);
    u.retryTimer = 0;
  }

  private sendHarvesterToUnload(u: Unit, def: UnitDef): void {
    const b = this.findNearestRefinery(u);
    if (!b) { u.hState = 'idle'; u.retryTimer = 1.4; return; }
    const dock = this.dockCenter(b);
    const p = this.map.findPath(u.x, u.y, dock.x, dock.y);
    if (!p) { u.hState = 'idle'; u.retryTimer = 1.4; return; }
    u.refineryId = b.id;
    u.path = p;
    u.hState = 'movingRefinery';
    u.order = { type: 'idle' };
  }

  private updateHarvester(u: Unit, def: UnitDef, dt: number): void {
    const cap = def.cargo!;
    // Manual move overrides logistics until it finishes.
    if (u.order.type === 'move') {
      if (this.followMove(u, def, dt)) {
        u.order = { type: 'idle' };
        u.hState = 'idle';
        u.hTile = null;
        u.retryTimer = 0;
      } else {
        // keep order move; followMove already handled movement
      }
      return;
    }
    // Harvesters never attack; any lingering attack order is dropped.
    if (u.order.type !== 'idle') u.order = { type: 'idle' };

    switch (u.hState) {
      case 'idle': {
        if (u.retryTimer > 0) { u.retryTimer -= dt; break; }
        if (u.cargo >= cap - 0.5) {
          this.sendHarvesterToUnload(u, def);
          break;
        }
        let node = u.hTile != null ? this.map.crystal.get(u.hTile) : undefined;
        if (!node || node.amount <= 0.5) node = this.map.nearestCrystal(u.x, u.y) ?? undefined;
        if (!node) { u.hTile = null; u.retryTimer = 0.8; break; }
        this.sendHarvesterToField(u, node.tx, node.ty);
        if (u.hState === 'idle') u.retryTimer = 1.2;
        break;
      }
      case 'movingField': {
        if (u.hTile == null) { u.hState = 'idle'; break; }
        const tx = u.hTile % MAP_W;
        const ty = (u.hTile / MAP_W) | 0;
        const node = this.map.crystal.get(u.hTile);
        if (!node || node.amount <= 0.5) { u.hState = 'idle'; u.hTile = null; u.path = []; break; }
        const cx = tx + 0.5;
        const cy = ty + 0.5;
        if (u.path.length === 0) {
          const d = Math.hypot(cx - u.x, cy - u.y);
          if (d <= 0.3) {
            u.x = cx; u.y = cy; u.path = [];
            u.hState = 'harvesting';
            u.cooldown = 0;
            break;
          }
          u.repathTimer -= dt;
          if (u.repathTimer <= 0) {
            u.repathTimer = 0.5;
            const p = this.map.findPath(u.x, u.y, cx, cy);
            if (p) u.path = p;
            else { u.hState = 'idle'; u.retryTimer = 1.2; }
          }
          break;
        }
        this.followPath(u, def, dt);
        if (u.path.length === 0) {
          const d = Math.hypot(cx - u.x, cy - u.y);
          if (d <= 0.3) {
            u.x = cx; u.y = cy;
            u.hState = 'harvesting';
            u.cooldown = 0;
          }
        }
        break;
      }
      case 'harvesting': {
        if (u.hTile == null) { u.hState = 'idle'; break; }
        const node = this.map.crystal.get(u.hTile);
        if (!node || node.amount <= 0.02) { u.hState = 'idle'; u.hTile = null; break; }
        if (u.cargo >= cap - 0.01) { this.sendHarvesterToUnload(u, def); break; }
        const rate = 68;
        const want = Math.min(rate * dt, cap - u.cargo, node.amount);
        node.amount -= want;
        u.cargo += want;
        if (node.amount <= 0.02) {
          u.hState = 'idle';
          u.hTile = null;
          if (u.cargo >= cap - 0.5) this.sendHarvesterToUnload(u, def);
          break;
        }
        if (u.cargo >= cap - 0.01) this.sendHarvesterToUnload(u, def);
        break;
      }
      case 'movingRefinery': {
        let b = this.buildings.find((x) => x.id === u.refineryId && x.team === u.team && x.type === 'refinery' && x.complete && !x.dead);
        if (!b) {
          b = this.findNearestRefinery(u) ?? undefined;
          if (!b) { u.hState = 'idle'; u.path = []; u.refineryId = -1; u.retryTimer = 1.5; break; }
          u.refineryId = b.id;
          const dock0 = this.dockCenter(b);
          const p0 = this.map.findPath(u.x, u.y, dock0.x, dock0.y);
          if (p0) u.path = p0; else { u.hState = 'idle'; u.retryTimer = 1.5; break; }
        }
        const dock = this.dockCenter(b);
        if (u.path.length === 0) {
          const d = Math.hypot(dock.x - u.x, dock.y - u.y);
          if (d <= 0.3) {
            u.x = dock.x; u.y = dock.y; u.path = [];
            u.hState = 'unloading';
            u.unloadTimer = 1.15;
            break;
          }
          u.repathTimer -= dt;
          if (u.repathTimer <= 0) {
            u.repathTimer = 0.5;
            const p = this.map.findPath(u.x, u.y, dock.x, dock.y);
            if (p) u.path = p;
            else { u.hState = 'idle'; u.retryTimer = 1.2; }
          }
          break;
        }
        this.followPath(u, def, dt);
        if (u.path.length === 0) {
          const d = Math.hypot(dock.x - u.x, dock.y - u.y);
          if (d <= 0.35) {
            u.hState = 'unloading';
            u.unloadTimer = 1.15;
          }
        }
        break;
      }
      case 'unloading': {
        const b = this.buildings.find((x) => x.id === u.refineryId && x.team === u.team && x.type === 'refinery' && x.complete && !x.dead);
        if (!b) { u.hState = 'idle'; u.retryTimer = 0.8; break; }
        u.unloadTimer -= dt;
        if (u.unloadTimer <= 0) {
          const amount = Math.round(u.cargo);
          if (amount > 0) {
            const aiBonus = this.netMode === 'local' && u.team === 'enemy';
            const gain = aiBonus ? amount * DIFFICULTIES[this.difficulty].aiIncome : amount;
            this.credits[u.team] += gain;
            this.statsByTeam[u.team].creditsHarvested += amount;
            if (u.team === this.localTeam) this.emitSfx('unload', u.x, u.y);
          }
          u.cargo = 0;
          u.hState = 'idle';
          u.hTile = null;
          u.retryTimer = 0;
          const iso = tileToIso(u.x, u.y);
          this.spawnRing(iso.x, iso.y, 5, 30, COLORS[u.team].primary, 0.35);
        }
        break;
      }
    }
  }

  private separateUnits(): void {
    const arr = this.units;
    const len = arr.length;
    for (let i = 0; i < len; i++) {
      const a = arr[i];
      if (a.dead) continue;
      if (a.hState === 'harvesting' || a.hState === 'unloading') continue;
      const ra = UNITS[a.type].radius;
      for (let j = i + 1; j < len; j++) {
        const b = arr[j];
        if (b.dead) continue;
        if (b.hState === 'harvesting' || b.hState === 'unloading') continue;
        const minD = (ra + UNITS[b.type].radius) * 0.78;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) { dx = (Math.random() - 0.5) * 0.02; dy = (Math.random() - 0.5) * 0.02; d = Math.sqrt(dx * dx + dy * dy); }
        const push = (minD - d) * 0.5;
        const ux = dx / d;
        const uy = dy / d;
        const ax = clamp(a.x - ux * push, 0.3, MAP_W - 0.3);
        const ay = clamp(a.y - uy * push, 0.3, MAP_H - 0.3);
        const bx = clamp(b.x + ux * push, 0.3, MAP_W - 0.3);
        const by = clamp(b.y + uy * push, 0.3, MAP_H - 0.3);
        if (!this.map.blockedAtFrac(ax, ay)) { a.x = ax; a.y = ay; }
        if (!this.map.blockedAtFrac(bx, by)) { b.x = bx; b.y = by; }
      }
    }
  }

  // ---------------------------------------------------------------- damage

  private applyDamage(target: Unit | Building, raw: number, dmgType: DamageType, sourceTeam: Team, sourceId = -1): void {
    if (target.dead) return;
    const targetTeam = target.team;
    if (targetTeam === sourceTeam) return;
    const isUnit = 'x' in target;
    const armor: ArmorClass = isUnit ? UNITS[target.type].category : 'building';
    const mult = DAMAGE_MULT[dmgType][armor];
    const dmg = raw * mult;
    const hx = isUnit ? target.x : target.tx + target.w / 2;
    const hy = isUnit ? target.y : target.ty + target.h / 2;
    if (targetTeam === this.localTeam && sourceTeam !== this.localTeam && dmg > 0 && this.netMode !== 'guest' && this.time - this.underAttackAt > 7) {
      this.underAttackAt = this.time;
      this.addAlert(isUnit ? 'Forces under attack!' : 'Base under attack!', 'warn', hx, hy);
      this.emitSfx('alert', hx, hy);
    }
    target.hp -= dmg;
    target.hitFlash = 1;
    if (target.hp <= 0) {
      target.hp = 0;
      this.killEntity(target, sourceTeam, sourceId);
      return;
    }
    // Idle combat units retaliate against their attacker, and nearby idle defenders
    // rally to a building that comes under fire. Applies to both teams in online play.
    if (sourceTeam !== targetTeam && sourceId > 0) {
      if (isUnit && target.type !== 'harvester' && target.order.type === 'idle') {
        const src = this.findEntity(sourceId);
        if (src && (targetTeam === 'enemy' || this.isEntityVisible(src.entity, targetTeam))) {
          target.order = { type: 'attack', targetId: sourceId };
          target.repathTimer = 0;
        }
      } else if (!isUnit) {
        const src = this.findEntity(sourceId);
        if (src && (targetTeam === 'enemy' || this.isEntityVisible(src.entity, targetTeam))) {
          for (const u of this.units) {
            if (u.dead || u.team !== targetTeam || u.type === 'harvester' || u.order.type !== 'idle') continue;
            if (Math.hypot(u.x - hx, u.y - hy) < 11) {
              u.order = { type: 'attack', targetId: sourceId };
              u.repathTimer = 0;
            }
          }
        }
      }
    }
  }

  private applyAoE(team: Team, x: number, y: number, radius: number, raw: number, dmgType: DamageType, sourceId = -1): void {
    for (const u of [...this.units]) {
      if (u.dead || u.team === team) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d <= radius + UNITS[u.type].radius) this.applyDamage(u, raw, dmgType, team, sourceId);
    }
    for (const b of [...this.buildings]) {
      if (b.dead || b.team === team) continue;
      const dx = Math.max(b.tx - x, 0, x - (b.tx + b.w));
      const dy = Math.max(b.ty - y, 0, y - (b.ty + b.h));
      if (Math.hypot(dx, dy) <= radius) this.applyDamage(b, raw, dmgType, team, sourceId);
    }
  }

  private killEntity(e: Unit | Building, sourceTeam: Team, _sourceId: number): void {
    if (e.dead) return;
    e.dead = true;
    this.idIndex?.delete(e.id);
    this.selectedIds.delete(e.id);
    const isoCenter = 'x' in e ? tileToIso(e.x, e.y) : tileToIso(e.tx + e.w / 2, e.ty + e.h / 2);
    if ('x' in e) {
      const def = UNITS[e.type];
      this.statsByTeam[e.team].unitsLost++;
      this.statsByTeam[otherTeam(e.team)].enemiesDestroyed++;
      this.addExplosionIso(isoCenter.x, isoCenter.y - 6, def.category === 'vehicle' ? 1.15 : 0.72);
      this.emitSfx(def.category === 'vehicle' ? 'explode' : 'explodeSmall', e.x, e.y);
      return;
    }
    // Building destroyed.
    const def = BUILDINGS[e.type];
    this.map.clearOcc(e.tx, e.ty, e.w, e.h);
    if (e.type === 'radar' && e.team === this.localTeam && this.strikeTargeting) this.strikeTargeting = false;
    this.addExplosionIso(isoCenter.x, isoCenter.y - 12, 1.7);
    const iso2 = isoCenter;
    for (let i = 0; i < 3; i++) {
      this.addExplosionIso(iso2.x + (Math.random() - 0.5) * 70, iso2.y - 10 + (Math.random() - 0.5) * 30, 1.05);
    }
    const own = e.team === this.localTeam;
    this.statsByTeam[e.team].buildingsLost++;
    this.statsByTeam[otherTeam(e.team)].enemiesDestroyed++;
    if (this.netMode === 'local') {
      if (own) this.addAlert(`${def.name} lost!`, 'bad', e.tx + e.w / 2, e.ty + e.h / 2);
      else this.addAlert(`${def.name} destroyed`, 'good', e.tx + e.w / 2, e.ty + e.h / 2);
    } else {
      const faction = e.team === 'player' ? 'Vanguard' : 'Crimson';
      this.addAlert(`${faction} ${def.name} destroyed!`, own ? 'bad' : 'good', e.tx + e.w / 2, e.ty + e.h / 2);
    }
    this.emitSfx('explodeBig', e.tx + e.w / 2, e.ty + e.h / 2);
    this.recalcPower(e.team);
    this.computeVisionNow();
  }

  private cleanupDead(): void {
    if (this.units.some((u) => u.dead)) { this.units = this.units.filter((u) => !u.dead); this.idIndex = null; }
    if (this.buildings.some((b) => b.dead)) { this.buildings = this.buildings.filter((b) => !b.dead); this.idIndex = null; }
  }

  private checkEnd(): void {
    if (this.mode !== 'play') return;
    const ownBuildings = this.buildings.some((b) => b.team === this.localTeam && !b.dead);
    const foeBuildings = this.buildings.some((b) => b.team === this.foeTeam && !b.dead);
    if (!ownBuildings) {
      this.mode = 'lost';
      this.placingType = null;
      this.attackMoveTargeting = false;
      this.strikeTargeting = false;
      this.emitSfx('defeat');
    } else if (!foeBuildings) {
      this.mode = 'won';
      this.placingType = null;
      this.attackMoveTargeting = false;
      this.strikeTargeting = false;
      this.emitSfx('victory');
    }
  }

  // ---------------------------------------------------------------- projectiles & strikes

  private updateProjectiles(dt: number): void {
    if (!this.projectiles.length) return;
    const next: Projectile[] = [];
    for (const p of this.projectiles) {
      p.life -= dt;
      const ref = this.findEntity(p.targetId);
      if (ref && !ref.entity.dead) {
        const tp = this.targetCenter(ref.entity);
        p.tx = tp.x; p.ty = tp.y;
      }
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const step = p.speed * dt;
      p.trailTimer -= dt;
      if (p.trailTimer <= 0) {
        p.trailTimer = p.kind === 'rocket' ? 0.035 : 0.05;
        const iso = tileToIso(p.x, p.y);
        const c = COLORS[p.team].primary;
        if (p.kind === 'rocket') {
          this.pushParticle({ kind: 'smoke', x: iso.x, y: iso.y - 15, vx: (Math.random() - 0.5) * 10, vy: -8, life: 0.65, maxLife: 0.65, size: 3.2, grow: 11, color: '#66727a', gravity: 0, drag: 1.2 });
        } else {
          this.pushParticle({ kind: 'spark', x: iso.x, y: iso.y - 15, vx: 0, vy: 0, life: 0.22, maxLife: 0.22, size: 1.2, grow: 0, color: '#ffe2a0', gravity: 0, drag: 0 });
        }
        void c;
      }
      if (d <= step + 0.06 || p.life <= 0) {
        const hit = ref && !ref.entity.dead ? ref : null;
        if (hit) {
          if (p.splash > 0) this.applyAoE(p.team, p.tx, p.ty, p.splash, p.damage, p.damageType, p.sourceId);
          else this.applyDamage(hit.entity, p.damage, p.damageType, p.team, p.sourceId);
        }
        const iso = tileToIso(p.tx, p.ty);
        this.addExplosionIso(iso.x, iso.y, p.kind === 'rocket' ? 0.85 : 0.8, false);
        this.emitSfx(p.kind === 'rocket' ? 'rocketHit' : 'shellHit', p.tx, p.ty);
      } else {
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
        next.push(p);
      }
    }
    this.projectiles = next;
  }

  private updateBallistics(dt: number): void {
    if (!this.ballistics.length) return;
    const next: Ballistic[] = [];
    for (const b of this.ballistics) {
      b.t += dt;
      if (b.t >= b.duration) {
        this.applyAoE(b.team, b.x1, b.y1, b.splash, b.damage, b.damageType, b.sourceId);
        const iso = tileToIso(b.x1, b.y1);
        this.addExplosionIso(iso.x, iso.y, b.kind === 'artillery' ? 1.5 : 0.9, b.kind === 'artillery');
        this.emitSfx(b.kind === 'artillery' ? 'artilleryHit' : 'grenadeHit', b.x1, b.y1);
      } else {
        next.push(b);
      }
    }
    this.ballistics = next;
  }

  private updateStrikes(dt: number): void {
    if (!this.strikes.length) return;
    const next: Strike[] = [];
    for (const s of this.strikes) {
      s.elapsed += dt;
      while (s.blastsLeft > 0 && s.elapsed >= s.nextBlast) {
        const fired = STRIKE.blasts - s.blastsLeft;
        const rad = s.blastsLeft === 1 ? 0 : (0.35 + 0.65 * Math.sqrt(fired / Math.max(1, STRIKE.blasts - 1))) * STRIKE.spread;
        const ang = s.seed + fired * 2.39996;
        const bx = clamp(s.tx + Math.cos(ang) * rad, 0.6, MAP_W - 0.6);
        const by = clamp(s.ty + Math.sin(ang) * rad, 0.6, MAP_H - 0.6);
        s.blastsLeft--;
        s.lastBlast = s.elapsed;
        s.nextBlast = s.elapsed + 0.26 + Math.random() * 0.07;
        this.applyAoE(otherTeam(s.team), bx, by, STRIKE.blastRadius, STRIKE.blastDamage, 'artillery', -1);
        const iso = tileToIso(bx, by);
        this.addExplosionIso(iso.x, iso.y, 1.85, true);
        this.spawnRing(iso.x, iso.y, 12, 120, '#ffd27a', 0.5);
        // A bright orbital lance.
        this.pushParticle({ kind: 'flash', x: iso.x, y: iso.y - 80, vx: 0, vy: 0, life: 0.16, maxLife: 0.16, size: 26, grow: 22, color: '#bfefff', gravity: 0, drag: 0 });
        this.tracers.push({ x1: iso.x + (Math.random() - 0.5) * 20, y1: iso.y - 520, x2: iso.x, y2: iso.y - 4, life: 0.2, maxLife: 0.2, width: 7, color: '#9deaff' });
        this.emitSfx('strikeBlast', bx, by);
      }
      if (s.blastsLeft === 0 && s.elapsed > s.lastBlast + 0.7) s.dead = true;
      if (!s.dead) next.push(s);
    }
    this.strikes = next;
  }

  // ---------------------------------------------------------------- effects

  private pushParticle(p: Particle): void {
    // Pooled particle cap: 350 on desktop, 180 on touch devices (coarse pointer).
    if (this.particles.length >= particleCap()) return;
    this.particles.push(p);
  }

  private spawnRing(x: number, y: number, size: number, grow: number, color: string, life: number): void {
    this.pushParticle({ kind: 'ring', x, y, vx: 0, vy: 0, life, maxLife: life, size, grow, color, gravity: 0, drag: 0 });
  }

  private spawnFlash(x: number, y: number, scale: number, color = '#ffd58a'): void {
    this.pushParticle({ kind: 'flash', x, y, vx: 0, vy: 0, life: 0.09, maxLife: 0.09, size: 6 * scale, grow: 12 * scale, color, gravity: 0, drag: 0 });
  }

  private spawnSpark(x: number, y: number, scale = 1): void {
    const ang = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 80;
    this.pushParticle({ kind: 'spark', x, y, vx: Math.cos(ang) * sp * scale, vy: Math.sin(ang) * sp * scale - 24, life: 0.2 + Math.random() * 0.25, maxLife: 0.45, size: 1.1 + Math.random() * 1.1, grow: 0, color: Math.random() > 0.4 ? '#ffe7ad' : '#ffb054', gravity: 120, drag: 1.6 });
  }

  private spawnSmoke(x: number, y: number, scale = 1): void {
    const life = 1.1 + Math.random() * 0.9;
    this.pushParticle({ kind: 'smoke', x: x + (Math.random() - 0.5) * 8, y, vx: (Math.random() - 0.5) * 14, vy: -12 - Math.random() * 10, life, maxLife: life, size: 5 * scale + Math.random() * 3, grow: 15 * scale, color: Math.random() > 0.5 ? '#3c474c' : '#4c585e', gravity: 0, drag: 0.5 });
  }

  private spawnFire(x: number, y: number, scale = 1): void {
    const life = 0.28 + Math.random() * 0.22;
    this.pushParticle({ kind: 'fire', x: x + (Math.random() - 0.5) * 8, y, vx: (Math.random() - 0.5) * 16, vy: -26 - Math.random() * 22, life, maxLife: life, size: (7 + Math.random() * 5) * scale, grow: 12 * scale, color: Math.random() > 0.4 ? '#ffb347' : '#ff7a3c', gravity: -20, drag: 1 });
  }

  private spawnDust(x: number, y: number, scale = 1): void {
    const life = 0.42 + Math.random() * 0.25;
    this.pushParticle({ kind: 'dust', x, y, vx: (Math.random() - 0.5) * 16, vy: -2 - Math.random() * 8, life, maxLife: life, size: 3.5 * scale, grow: 12 * scale, color: '#a99c7c', gravity: 0, drag: 1.2 });
  }

  private addExplosionIso(x: number, y: number, scale = 1, big = false): void {
    this.spawnRing(x, y, 8 * scale, 62 * scale, big ? '#ffe2a6' : '#ffd08a', 0.34 + 0.12 * scale);
    this.spawnFlash(x, y - 8 * scale, 1.9 * scale, '#ffe0a0');
    const fires = Math.round(3 + 2 * scale);
    for (let i = 0; i < fires; i++) this.spawnFire(x + (Math.random() - 0.5) * 22 * scale, y - 6 + (Math.random() - 0.5) * 12 * scale, scale);
    const smokes = Math.round(3 + 2 * scale);
    for (let i = 0; i < smokes; i++) this.spawnSmoke(x + (Math.random() - 0.5) * 26 * scale, y - 10 - Math.random() * 12, scale);
    const sparks = Math.round(4 + 4 * scale);
    for (let i = 0; i < sparks; i++) this.spawnSpark(x, y - 6, scale);
    const debris = big ? 6 : 3;
    for (let i = 0; i < debris; i++) {
      const life = 0.6 + Math.random() * 0.5;
      this.pushParticle({ kind: 'debris', x, y: y - 4, vx: (Math.random() - 0.5) * 110 * scale, vy: -50 - Math.random() * 70, life, maxLife: life, size: 1.5 + Math.random() * 2, grow: 0, color: '#20282b', gravity: 190, drag: 0.7 });
    }
  }

  private updateEffects(dt: number): void {
    const ps = this.particles;
    if (ps.length) {
      let w = 0;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
        if (p.drag > 0) {
          const f = Math.exp(-p.drag * dt);
          p.vx *= f;
          p.vy *= f;
        }
        ps[w++] = p;
      }
      ps.length = w;
    }
    const ts = this.tracers;
    if (ts.length) {
      let w = 0;
      for (let i = 0; i < ts.length; i++) {
        const t = ts[i];
        t.life -= dt;
        if (t.life > 0) ts[w++] = t;
      }
      ts.length = w;
    }
  }

  private updateAlerts(dt: number): void {
    if (!this.alerts.length) return;
    for (const a of this.alerts) a.remaining -= dt;
    this.alerts = this.alerts.filter((a) => a.remaining > 0);
    if (this.lastAlert && this.lastAlert.remaining <= 0) this.lastAlert = null;
  }
}

// Re-export geometry helpers used by the renderer/UI.
export { TILE_W, TILE_H };
