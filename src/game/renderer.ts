// Canvas renderer: terrain, crystals, fog, entities, effects, overlays and tactical minimap.

import { COLORS, UNITS, BUILDINGS, STRIKE, type BuildingTypeId } from './data';
import {
  tileToIso, isoToTile, WORLD_W, WORLD_H, MAP_W, MAP_H, HW, HH, idx, T_WATER,
  type CrystalNode,
} from './map';
import {
  type Game, type Unit, type Building, type Particle, type Projectile, type Ballistic,
  type Tracer, type Strike, type Order,
} from './engine';
import { StructurePainter } from './structures';
import { UnitPainter } from './units';

export interface HoverInfo {
  fx: number;
  fy: number;
  inside: boolean;
}
export interface DragRect { x0: number; y0: number; x1: number; y1: number }

export const MINI_W = 640;
export const MINI_H = 320;
const MIN_ZOOM = 0.62;
const MAX_ZOOM = 1.7;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
function screenAngleOfDir(dx: number, dy: number): number {
  return Math.atan2((dx + dy) * HH, (dx - dy) * HW);
}
function hash(n: number): number {
  let h = (n * 2654435761) | 0;
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  mini: HTMLCanvasElement;
  mctx: CanvasRenderingContext2D;
  game: Game;
  painter = new StructurePainter();
  units = new UnitPainter();
  w = 0;
  h = 0;
  dpr = 1;
  cam = { x: 1188, y: 990, zoom: 1.05 };
  hover: HoverInfo | null = null;
  dragRect: DragRect | null = null;
  shake = 0;
  ambient = 0;
  private tileX: Float32Array;
  private tileY: Float32Array;
  private bgGrad: CanvasGradient | null = null;
  private bgGradKey = '';
  private glowSprite: HTMLCanvasElement | null = null;
  private crystalGrads = new Map<string, { g1: CanvasGradient; g2: CanvasGradient }>();
  private crystalLayouts = new Map<number, { rx: number; ry: number; h: number; w: number; tilt: number }[]>();
  private entBuf: { y: number; b: Building | null; u: Unit | null; x: number; wy: number }[] = [];
  private entPool: { y: number; b: Building | null; u: Unit | null; x: number; wy: number }[] = [];
  private reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(canvas: HTMLCanvasElement, mini: HTMLCanvasElement, game: Game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.mini = mini;
    this.mctx = mini.getContext('2d')!;
    mini.width = MINI_W;
    mini.height = MINI_H;
    this.game = game;
    this.tileX = new Float32Array(MAP_W * MAP_H);
    this.tileY = new Float32Array(MAP_W * MAP_H);
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const p = tileToIso(tx + 0.5, ty + 0.5);
        this.tileX[idx(tx, ty)] = p.x;
        this.tileY[idx(tx, ty)] = p.y;
      }
    }
    this.resize();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const smallScreen = Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 520;
    // Device pixel ratio cap: 2 on desktop, 1.75 on phones.
    this.dpr = Math.min(smallScreen ? 1.75 : 2, window.devicePixelRatio || 1);
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nw = Math.max(320, Math.round(rect.width || 960));
    const nh = Math.max(240, Math.round(rect.height || 600));
    if (nw !== this.w || nh !== this.h) {
      this.w = nw;
      this.h = nh;
      this.canvas.width = Math.round(nw * this.dpr);
      this.canvas.height = Math.round(nh * this.dpr);
    }
    this.clampCamera();
  }

  // ---------------------------------------------------------------- camera

  addShake(n: number): void {
    if (this.reduced) return;
    this.shake = Math.min(18, Math.max(this.shake, n));
  }

  clampCamera(): void {
    const hw = this.w / (2 * this.cam.zoom);
    const hh = this.h / (2 * this.cam.zoom);
    const minX = 330 + Math.min(560, hw * 0.62);
    const maxX = WORLD_W - 330 - Math.min(560, hw * 0.62);
    const minY = 200 + Math.min(420, hh * 0.55);
    const maxY = WORLD_H - 200 - Math.min(420, hh * 0.55);
    this.cam.x = clamp(this.cam.x, Math.min(minX, maxX), Math.max(minX, maxX));
    this.cam.y = clamp(this.cam.y, Math.min(minY, maxY), Math.max(minY, maxY));
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.w / 2) / this.cam.zoom + this.cam.x, y: (sy - this.h / 2) / this.cam.zoom + this.cam.y };
  }
  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: (wx - this.cam.x) * this.cam.zoom + this.w / 2, y: (wy - this.cam.y) * this.cam.zoom + this.h / 2 };
  }
  screenToTile(sx: number, sy: number): { x: number; y: number } {
    const w = this.screenToWorld(sx, sy);
    return isoToTile(w.x, w.y);
  }
  tileToScreen(tx: number, ty: number): { x: number; y: number } {
    const iso = tileToIso(tx, ty);
    return this.worldToScreen(iso.x, iso.y);
  }
  centerOnTile(tx: number, ty: number): void {
    const iso = tileToIso(tx, ty);
    this.cam.x = iso.x;
    this.cam.y = iso.y;
    this.clampCamera();
  }
  centerOnIso(x: number, y: number): void {
    this.cam.x = x;
    this.cam.y = y;
    this.clampCamera();
  }
  zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.screenToWorld(sx, sy);
    this.cam.zoom = clamp(this.cam.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    const after = this.screenToWorld(sx, sy);
    this.cam.x += before.x - after.x;
    this.cam.y += before.y - after.y;
    this.clampCamera();
  }
  hoverCell(): { cx: number; cy: number } | null {
    if (!this.hover || !this.hover.inside) return null;
    return { cx: Math.floor(this.hover.fx), cy: Math.floor(this.hover.fy) };
  }

  // ---------------------------------------------------------------- main render

  render(dt: number): void {
    if (!this.reduced) this.ambient += dt;
    this.painter.ambient = this.ambient;
    this.units.ambient = this.ambient;
    if (this.shake > 0.02) this.shake *= Math.exp(-dt * 7.5); else this.shake = 0;
    const ctx = this.ctx;
    const { w, h, dpr, cam } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // Deep backdrop with a soft radial glow (mirrors --bg-void and crystal light).
    ctx.fillStyle = '#03070B';
    ctx.fillRect(0, 0, w, h);
    const bgKey = `${w}x${h}`;
    if (!this.bgGrad || this.bgGradKey !== bgKey) {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.55, 40, w * 0.5, h * 0.55, Math.max(w, h) * 0.75);
      bg.addColorStop(0, 'rgba(18,54,66,0.55)');
      bg.addColorStop(1, 'rgba(3,7,11,0)');
      this.bgGrad = bg;
      this.bgGradKey = bgKey;
    }
    ctx.fillStyle = this.bgGrad;
    ctx.fillRect(0, 0, w, h);

    const sx = (Math.random() - 0.5) * this.shake * 2;
    const sy = (Math.random() - 0.5) * this.shake * 1.4;
    const z = cam.zoom;
    const x0 = cam.x - w / (2 * z) - 100;
    const x1 = cam.x + w / (2 * z) + 100;
    const y0 = cam.y - h / (2 * z) - 80;
    const y1 = cam.y + h / (2 * z) + 80;

    ctx.save();
    ctx.translate(w / 2 + sx, h / 2 + sy);
    ctx.scale(z, z);
    ctx.translate(-cam.x, -cam.y);

    this.drawTerrain(ctx, x0, x1, y0, y1);
    this.drawWater(ctx, x0, x1, y0, y1);
    this.drawCrystals(ctx, x0, x1, y0, y1);
    this.drawFog(ctx, x0, x1, y0, y1);
    this.drawMotes(ctx, x0, x1, y0, y1);
    this.drawSelectionRings(ctx);
    this.drawEntities(ctx);
    this.drawTethers(ctx, x0, x1, y0, y1);
    this.drawProjectiles(ctx);
    this.drawParticles(ctx);
    this.drawOverlays(ctx, x0, x1, y0, y1);

    ctx.restore();

    if (this.dragRect) this.drawDragRect(ctx);
  }

  private drawTerrain(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number): void {
    const sx = Math.max(0, Math.floor(x0));
    const sy = Math.max(0, Math.floor(y0));
    const ex = Math.min(WORLD_W, Math.ceil(x1));
    const ey = Math.min(WORLD_H, Math.ceil(y1));
    if (ex <= sx || ey <= sy) return;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.game.map.baseCanvas, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
  }

  private drawWater(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number): void {
    const tiles = this.game.map.waterTiles;
    ctx.save();
    for (let k = 0; k < tiles.length; k++) {
      const i = tiles[k];
      const x = this.tileX[i];
      const y = this.tileY[i];
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const ph = this.ambient * 1.25 + i * 0.73;
      const a = 0.08 + 0.07 * (0.5 + 0.5 * Math.sin(ph));
      ctx.strokeStyle = `rgba(155, 232, 246, ${a.toFixed(3)})`;
      ctx.lineWidth = 1.15;
      const off = Math.sin(ph * 0.8) * 4;
      ctx.beginPath();
      ctx.moveTo(x - 10 + off, y + 2);
      ctx.quadraticCurveTo(x - 3 + off, y - 2.4, x + 5 + off, y + 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- crystals

  private drawCrystals(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number): void {
    const list = this.game.map.crystalList;
    // Soft ground glow first (additive, one cached sprite).
    const glow = this.glowSpriteEl();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const c of list) {
      if (c.amount <= 0.5) continue;
      const p = tileToIso(c.tx + 0.5, c.ty + 0.5);
      if (p.x < x0 - 50 || p.x > x1 + 50 || p.y < y0 - 40 || p.y > y1 + 40) continue;
      const ratio = c.amount / c.max;
      const pulse = 0.78 + 0.22 * Math.sin(this.ambient * 1.9 + c.tx * 0.9 + c.ty * 1.3);
      const rad = 32 + 22 * ratio;
      ctx.globalAlpha = clamp((0.14 + 0.2 * ratio) * pulse, 0, 1);
      ctx.drawImage(glow, p.x - rad, p.y - 4 - rad * 0.52, rad * 2, rad * 1.04);
    }
    ctx.restore();

    // Shard clusters.
    for (const c of list) {
      if (c.amount <= 0.5) continue;
      const p = tileToIso(c.tx + 0.5, c.ty + 0.5);
      if (p.x < x0 - 45 || p.x > x1 + 45 || p.y < y0 - 45 || p.y > y1 + 35) continue;
      this.drawCrystalCluster(ctx, c, p.x, p.y);
    }
  }

  /** Pre-rendered radial light sprite (crystals and other additive glows). */
  private glowSpriteEl(): HTMLCanvasElement {
    if (this.glowSprite) return this.glowSprite;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    gr.addColorStop(0, 'rgb(77, 232, 255)');
    gr.addColorStop(0.55, 'rgba(27, 125, 255, 0.38)');
    gr.addColorStop(1, 'rgba(10, 60, 120, 0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    this.glowSprite = c;
    return c;
  }

  private drawCrystalCluster(ctx: CanvasRenderingContext2D, c: CrystalNode, x: number, y: number): void {
    const ratio = clamp(c.amount / c.max, 0, 1);
    const seed = c.tx * 313 + c.ty * 977 + 11;
    const n = ratio < 0.25 ? 2 : ratio < 0.55 ? 3 : 4 + (hash(seed) > 0.55 ? 1 : 0);
    // Shard layout depends only on seed + shard count: cache it instead of rebuilding every frame.
    const layoutKey = seed * 16 + n;
    let shards = this.crystalLayouts.get(layoutKey);
    if (!shards) {
      const out: { rx: number; ry: number; h: number; w: number; tilt: number }[] = [];
      for (let i = 0; i < n; i++) {
        const r1 = hash(seed + i * 17);
        const r2 = hash(seed + i * 31 + 5);
        const r3 = hash(seed + i * 53 + 9);
        out.push({ rx: (r1 - 0.5) * 28, ry: (r2 - 0.5) * 11, h: 11 + r3 * 17, w: 4.4 + r2 * 3.8, tilt: (r1 - 0.5) * 8 });
      }
      // Back-to-front.
      out.sort((a, b) => a.ry - b.ry);
      if (this.crystalLayouts.size > 512) this.crystalLayouts.clear();
      this.crystalLayouts.set(layoutKey, out);
      shards = out;
    }
    const grow = 0.4 + 0.6 * ratio;
    const bucket = Math.round(ratio * 10);
    // Small dark base.
    ctx.fillStyle = 'rgba(4, 14, 18, 0.5)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 24, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let si = 0; si < shards.length; si++) {
      const s = shards[si];
      const bx = x + s.rx;
      const by = y + 2 + s.ry;
      const h = s.h * grow;
      const tipX = bx + s.tilt;
      const tipY = by - h;
      const gk = `${layoutKey}|${si}|${bucket}`;
      let pair = this.crystalGrads.get(gk);
      if (!pair) {
        const g1 = ctx.createLinearGradient(bx, by, tipX, tipY);
        g1.addColorStop(0, '#1B7DFF');
        g1.addColorStop(0.6, '#4DE8FF');
        g1.addColorStop(1, '#E8FDFF');
        const g2 = ctx.createLinearGradient(bx, by, tipX, tipY);
        g2.addColorStop(0, '#0E3F9E');
        g2.addColorStop(1, '#1B9BE0');
        pair = { g1, g2 };
        this.crystalGrads.set(gk, pair);
      }
      // Left facet (lit).
      ctx.beginPath();
      ctx.moveTo(bx - s.w * 0.62, by);
      ctx.lineTo(tipX - s.w * 0.12, tipY);
      ctx.lineTo(tipX + s.w * 0.12, tipY + h * 0.14);
      ctx.lineTo(bx + s.w * 0.06, by + 2.2);
      ctx.closePath();
      ctx.fillStyle = pair.g1;
      ctx.fill();
      // Right facet (deeper).
      ctx.beginPath();
      ctx.moveTo(bx + s.w * 0.06, by + 2.2);
      ctx.lineTo(tipX + s.w * 0.12, tipY + h * 0.14);
      ctx.lineTo(tipX + s.w * 0.3, tipY + h * 0.42);
      ctx.lineTo(bx + s.w * 0.62, by);
      ctx.closePath();
      ctx.fillStyle = pair.g2;
      ctx.fill();
      // Glint edge.
      ctx.strokeStyle = 'rgba(232, 253, 255, 0.62)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(tipX - s.w * 0.12, tipY);
      ctx.lineTo(bx - s.w * 0.2, by - h * 0.18);
      ctx.stroke();
    }
    if (this.crystalGrads.size > 1400) this.crystalGrads.clear();
    // Tip lights and floating mote (additive).
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let si = 0; si < shards.length; si++) {
      const s = shards[si];
      const tipX = x + s.rx + s.tilt;
      const tipY = y + 2 + s.ry - s.h * grow;
      const tw = 0.55 + 0.45 * Math.sin(this.ambient * 2.6 + seed + x + s.rx);
      ctx.fillStyle = `rgba(205, 250, 255, ${(0.6 * tw).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(tipX, tipY + 1, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    const m1 = (this.ambient * 0.55 + hash(seed + 3)) % 1;
    ctx.fillStyle = `rgba(160, 244, 255, ${(0.55 * (1 - m1)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x + Math.sin(m1 * 6 + seed) * 12, y - 6 - m1 * 22, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- fog

  private drawFog(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number): void {
    const map = this.game.map;
    const unseen = new Path2D();
    const explored = new Path2D();
    for (let i = 0; i < map.vis.length; i++) {
      if (map.vis[i] === 2) continue;
      const x = this.tileX[i];
      const y = this.tileY[i];
      if (x < x0 - 50 || x > x1 + 50 || y < y0 - 40 || y > y1 + 40) continue;
      const path = map.seen[i] ? explored : unseen;
      path.moveTo(x, y - HH - 0.5);
      path.lineTo(x + HW + 0.7, y);
      path.lineTo(x, y + HH + 0.5);
      path.lineTo(x - HW - 0.7, y);
      path.closePath();
    }
    ctx.fillStyle = 'rgba(4, 10, 14, 0.5)';
    ctx.fill(explored);
    ctx.fillStyle = 'rgba(3, 8, 11, 0.93)';
    ctx.fill(unseen);
  }

  /** Slow drifting dust and embers that give the battlefield ambient motion. */
  private drawMotes(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number): void {
    const t = this.ambient;
    const spanX = WORLD_W * 0.92;
    const spanY = WORLD_H * 0.92;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 36; i++) {
      const r1 = hash(i * 7.13 + 3.1);
      const r2 = hash(i * 3.71 + 9.4);
      const r3 = hash(i * 11.3 + 5.2);
      const x = 110 + r1 * spanX + t * (r3 - 0.5) * 9 + Math.sin(t * (0.15 + r3 * 0.2) + i * 1.7) * 42;
      if (x < x0 - 20 || x > x1 + 20) continue;
      const rawY = 80 + r2 * spanY + Math.cos(t * (0.11 + r1 * 0.14) + i) * 24 - t * (2.2 + r3 * 3.4);
      const y = 80 + ((((rawY - 80) % spanY) + spanY) % spanY);
      if (y < y0 - 20 || y > y1 + 20) continue;
      const tw = 0.5 + 0.5 * Math.sin(t * (0.8 + r2) + i * 2.3);
      ctx.globalAlpha = 0.1 + r3 * 0.2 * tw;
      ctx.fillStyle = r1 > 0.74 ? '#ffd9a0' : '#9fe9ff';
      ctx.beginPath();
      ctx.arc(x, y, 0.9 + r2 * 1.5 + tw * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- entities

  private drawEntities(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    const buf = this.entBuf;
    const pool = this.entPool;
    while (buf.length) pool.push(buf.pop()!);
    for (const b of g.buildings) {
      if (b.dead) continue;
      if (b.team !== g.localTeam && !g.isEntityVisible(b)) continue;
      const c = tileToIso(b.tx + b.w / 2, b.ty + b.h / 2);
      const it = pool.pop() ?? { y: 0, b: null, u: null, x: 0, wy: 0 };
      it.y = c.y + 3; it.b = b; it.u = null; it.x = c.x; it.wy = c.y;
      buf.push(it);
    }
    for (const u of g.units) {
      if (u.dead) continue;
      if (u.team !== g.localTeam && !g.isEntityVisible(u)) continue;
      const iso = tileToIso(u.x, u.y);
      const it = pool.pop() ?? { y: 0, b: null, u: null, x: 0, wy: 0 };
      it.y = iso.y; it.b = null; it.u = u; it.x = iso.x; it.wy = iso.y;
      buf.push(it);
    }
    buf.sort((a, b) => a.y - b.y);
    for (const it of buf) {
      if (it.b) this.drawBuilding(ctx, it.b, it.x, it.wy);
      else if (it.u) this.units.draw(ctx, it.u);
    }
  }

  private drawBuilding(ctx: CanvasRenderingContext2D, b: Building, x: number, y: number): void {
    const def = BUILDINGS[b.type];
    ctx.save();
    ctx.translate(x, y);
    if (!b.complete) ctx.globalAlpha = 0.6;
    this.painter.draw(ctx, b.type, b.team, b.turretAngle);
    ctx.restore();
    if (!b.complete) {
      // Holographic construction scaffold.
      ctx.save();
      ctx.globalAlpha = 0.9;
      const pal = COLORS[b.team];
      const a = def.w / 2;
      const bH = def.h / 2;
      const N = tileToIso(b.tx, b.ty);
      const E = tileToIso(b.tx + def.w, b.ty);
      const S = tileToIso(b.tx + def.w, b.ty + def.h);
      const W = tileToIso(b.tx, b.ty + def.h);
      ctx.strokeStyle = pal.primary + '66';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -this.ambient * 14;
      ctx.beginPath();
      ctx.moveTo(N.x, N.y - (def.h - 1) * HH + 2);
      ctx.lineTo(E.x, E.y - (def.h - 1) * HH);
      ctx.lineTo(S.x, S.y - (def.h - 1) * HH);
      ctx.lineTo(W.x, W.y - (def.h - 1) * HH);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      // Corner poles and top braces.
      const h = def.barHeight * 0.82;
      const corners: [{ x: number; y: number }, { x: number; y: number }][] = [
        [tileToIso(b.tx + a * 2, b.ty), tileToIso(b.tx + a * 2, b.ty)],
      ];
      void corners;
      const baseCorners = [E, S, W, N];
      for (const c of baseCorners) {
        const gy = c.y - (def.h - 1.35) * HH - 3;
        ctx.strokeStyle = pal.primary + '99';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(c.x, gy);
        ctx.lineTo(c.x, gy - h);
        ctx.stroke();
        const blink = 0.5 + 0.5 * Math.sin(this.ambient * 5 + c.x);
        ctx.fillStyle = `rgba(255, 196, 92, ${(0.45 + 0.55 * blink).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(c.x, gy - h, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      void bH;
      ctx.restore();
    }
  }

  private drawSelectionRings(ctx: CanvasRenderingContext2D): void {
    const sel = this.game.selectedIds;
    for (const u of this.game.units) {
      if (u.dead || !sel.has(u.id)) continue;
      const def = UNITS[u.type];
      const iso = tileToIso(u.x, u.y);
      const rx = def.category === 'infantry' ? 15 : 25;
      const col = u.team === this.game.localTeam ? '#7CF3FF' : '#FF8291';
      const pulse = 0.75 + 0.25 * Math.sin(this.ambient * 4);
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y + 1.5, rx, rx * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = pulse * 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(iso.x, iso.y + 1.5, rx + 4, (rx + 4) * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Corner ticks.
      ctx.globalAlpha = pulse * 0.9;
      ctx.lineWidth = 1.6;
      for (const s of [-1, 1]) {
        const tx = iso.x + s * rx * 0.82;
        const ty = iso.y + 1.5 + s * rx * 0.29;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 4);
        ctx.lineTo(tx, ty + 4);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const b of this.game.buildings) {
      if (b.dead || !sel.has(b.id)) continue;
      const col = b.team === this.game.localTeam ? '#7CF3FF' : '#FF8291';
      const c1 = tileToIso(b.tx, b.ty);
      const c2 = tileToIso(b.tx + b.w, b.ty);
      const c3 = tileToIso(b.tx + b.w, b.ty + b.h);
      const c4 = tileToIso(b.tx, b.ty + b.h);
      const yOff = -(b.w + b.h - 2) * HH + 1;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.85 + 0.15 * Math.sin(this.ambient * 4);
      ctx.lineWidth = 2;
      ctx.setLineDash([9, 5]);
      ctx.lineDashOffset = -this.ambient * 10;
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y + yOff);
      ctx.lineTo(c2.x, c2.y + yOff);
      ctx.lineTo(c3.x, c3.y + yOff);
      ctx.lineTo(c4.x, c4.y + yOff);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- harvesting beams

  private drawTethers(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number): void {
    for (const u of this.game.units) {
      if (u.dead || u.type !== 'harvester' || u.hState !== 'harvesting' || u.hTile == null) continue;
      if (u.team !== this.game.localTeam && !this.game.isEntityVisible(u)) continue;
      const c = this.game.map.crystal.get(u.hTile);
      if (!c || c.amount <= 0.02) continue;
      const from = tileToIso(c.tx + 0.5, c.ty + 0.5);
      const to = tileToIso(u.x, u.y);
      if (from.x < x0 - 80 || from.x > x1 + 80 || from.y < y0 - 80 || from.y > y1 + 80) continue;
      to.y -= 13;
      const midX = (from.x + to.x) / 2;
      const midY = Math.min(from.y, to.y) - 20;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
      grad.addColorStop(0, 'rgba(70, 210, 255, 0.15)');
      grad.addColorStop(0.45, 'rgba(120, 240, 255, 0.75)');
      grad.addColorStop(1, 'rgba(220, 252, 255, 0.95)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = -this.ambient * 70;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y - 6);
      ctx.quadraticCurveTo(midX, midY, to.x, to.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.16;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const pulse = 0.7 + 0.3 * Math.sin(this.ambient * 6);
      ctx.fillStyle = `rgba(140, 244, 255, ${(0.35 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(from.x, from.y, 17 * pulse, 8 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(225, 252, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(to.x, to.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- projectiles

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    const g = this.game;
    // Lobbed shells and grenades.
    for (const b of g.ballistics) {
      this.drawBallistic(ctx, b);
    }
    // Guided rockets and tank shells.
    for (const p of g.projectiles) {
      const iso = tileToIso(p.x, p.y);
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const ang = screenAngleOfDir(dx, dy);
      ctx.save();
      ctx.translate(iso.x, iso.y - 16);
      ctx.rotate(ang);
      if (p.kind === 'rocket') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fl = 6 + Math.random() * 5;
        ctx.fillStyle = 'rgba(255, 196, 100, 0.9)';
        ctx.beginPath();
        ctx.moveTo(-7, 0); ctx.lineTo(-7 - fl, (Math.random() - 0.5) * 3); ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 245, 210, 0.95)';
        ctx.beginPath();
        ctx.ellipse(-8, 0, 4, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#d9e6e9';
        ctx.beginPath();
        ctx.moveTo(9, 0); ctx.lineTo(3, -3); ctx.lineTo(-7, -3); ctx.lineTo(-7, 3); ctx.lineTo(3, 3);
        ctx.closePath();
        ctx.fill();
        const pal = COLORS[p.team];
        ctx.fillStyle = pal.warm;
        ctx.beginPath();
        ctx.moveTo(10, 0); ctx.lineTo(3, -3); ctx.lineTo(3, 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = pal.primary;
        ctx.fillRect(-3, -3.2, 2.2, 6.4);
        ctx.fillStyle = '#1a272d';
        ctx.beginPath();
        ctx.moveTo(-7, -3); ctx.lineTo(-11, -5.4); ctx.lineTo(-11, -2); ctx.closePath();
        ctx.moveTo(-7, 3); ctx.lineTo(-11, 5.4); ctx.lineTo(-11, 2); ctx.closePath();
        ctx.fill();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255, 220, 150, 0.7)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-1, 0); ctx.lineTo(-14 - Math.random() * 4, 0);
        ctx.stroke();
        ctx.fillStyle = COLORS[p.team].glow;
        ctx.beginPath();
        ctx.ellipse(1, 0, 3.4, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff6da';
        ctx.beginPath();
        ctx.arc(1, 0, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    // Tracers (additive).
    if (g.tracers.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const t of g.tracers) {
        const a = clamp(t.life / t.maxLife, 0, 1);
        ctx.strokeStyle = t.color;
        ctx.globalAlpha = a * 0.28;
        ctx.lineWidth = t.width * 3.2;
        ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke();
        ctx.globalAlpha = a * 0.95;
        ctx.lineWidth = t.width;
        ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawBallistic(ctx: CanvasRenderingContext2D, b: Ballistic): void {
    const t = clamp(b.t / b.duration, 0, 1);
    const tx = lerp(b.x0, b.x1, t);
    const ty = lerp(b.y0, b.y1, t);
    const iso = tileToIso(tx, ty);
    const target = tileToIso(b.x1, b.y1);
    const arc = 4 * t * (1 - t) * b.height;
    const col = b.team === 'player' ? '#ffc15a' : '#ff6b5c';
    // Impact reticle on the ground.
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.28 + 0.3 * t;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = -this.ambient * 16;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y, b.splash * 34, b.splash * 17, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.5 + 0.3 * t;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y, 3.5, 1.8, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Ground shadow of the shell.
    const shrink = 1 - (arc / (b.height + 90)) * 0.55;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(iso.x, iso.y + 2, 6 * shrink, 3 * shrink, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Shell in the air.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const px = iso.x;
    const py = iso.y - arc - 8;
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = b.kind === 'artillery' ? 3.2 : 2.2;
    const ang = screenAngleOfDir(b.x1 - b.x0, b.y1 - b.y0);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - Math.cos(ang) * (b.kind === 'artillery' ? 20 : 10), py - Math.sin(ang) * (b.kind === 'artillery' ? 20 : 10) + 4);
    ctx.stroke();
    ctx.fillStyle = '#fff0ca';
    ctx.beginPath();
    ctx.arc(px, py, b.kind === 'artillery' ? 3.4 : 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(px, py, b.kind === 'artillery' ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------- particles

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    const ps = this.game.particles;
    if (!ps.length) return;
    ctx.save();
    for (const p of ps) {
      const t = clamp(1 - p.life / p.maxLife, 0, 1);
      if (p.kind === 'smoke' || p.kind === 'dust') {
        const r = p.size + t * p.grow;
        ctx.globalAlpha = (1 - t) * (p.kind === 'smoke' ? 0.4 : 0.26);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'debris') {
        ctx.globalAlpha = clamp(p.life * 3, 0, 1) * 0.9;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of ps) {
      const t = clamp(1 - p.life / p.maxLife, 0, 1);
      if (p.kind === 'fire') {
        const r = p.size + t * p.grow;
        ctx.globalAlpha = (1 - t) * 0.75;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = (1 - t) * 0.6;
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'flash') {
        const r = p.size + t * p.grow;
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(1, r));
        gr.addColorStop(0, p.color);
        gr.addColorStop(0.4, p.color + '88');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'spark') {
        ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else if (p.kind === 'ring') {
        const r = p.size + t * p.grow;
        ctx.globalAlpha = (1 - t) * 0.8;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5 + (1 - t) * 2.2;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- overlays

  private drawBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, ratio: number, color: string, strong = false): void {
    const r = clamp(ratio, 0, 1);
    ctx.fillStyle = 'rgba(4, 9, 12, 0.86)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = strong ? 'rgba(150, 210, 225, 0.28)' : 'rgba(255, 255, 255, 0.11)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * r, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(x, y, w * r, 1);
    ctx.fillStyle = 'rgba(4, 9, 12, 0.55)';
    for (let i = 1; i < 4; i++) ctx.fillRect(x + (w * i) / 4, y, 1, h);
  }

  private drawOverlays(ctx: CanvasRenderingContext2D, x0: number, x1: number, y0: number, y1: number): void {
    const g = this.game;
    const inView = (x: number, y: number, m = 90) => x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m;

    // Rally flags for own production structures.
    for (const b of g.buildings) {
      if (b.dead || !b.hasRally || b.team !== g.localTeam || (b.type !== 'barracks' && b.type !== 'factory')) continue;
      const p = tileToIso(b.rallyTx, b.rallyTy);
      if (!inView(p.x, p.y)) continue;
      const col = COLORS.player.primary;
      const bob = Math.sin(this.ambient * 3 + b.id) * 2;
      ctx.save();
      ctx.globalAlpha = b.complete ? 0.92 : 0.55;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 10, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y - 22 + bob);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(p.x + 1, p.y - 22 + bob);
      ctx.lineTo(p.x + 13, p.y - 17 + bob);
      ctx.lineTo(p.x + 1, p.y - 12 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Active orbital strikes.
    for (const s of g.strikes) this.drawStrikeReticle(ctx, s.tx, s.ty, false, s);

    // 1. Health and progress bars.
    for (const u of g.units) {
      if (u.dead) continue;
      if (u.team !== g.localTeam && !g.isEntityVisible(u)) continue;
      const iso = tileToIso(u.x, u.y);
      if (!inView(iso.x, iso.y)) continue;
      const def = UNITS[u.type];
      const sel = g.selectedIds.has(u.id);
      const ratio = u.hp / u.maxHp;
      if (!sel && ratio >= 0.999) continue;
      const topY = iso.y - (def.category === 'infantry' ? 37 : u.type === 'harvester' ? 33 : 32);
      const w = def.category === 'infantry' ? 24 : u.type === 'buggy' ? 28 : 36;
              const col = ratio > 0.55 ? (u.team === g.localTeam ? '#7bf0ab' : '#ff6a5c') : ratio > 0.28 ? '#ffc857' : '#ff5d4b';
      this.drawBar(ctx, iso.x - w / 2, topY, w, 4, ratio, col, sel);
    }
    for (const b of g.buildings) {
      if (b.dead) continue;
      if (b.team !== g.localTeam && !g.isEntityVisible(b)) continue;
      const c = tileToIso(b.tx + b.w / 2, b.ty + b.h / 2);
      if (!inView(c.x, c.y)) continue;
      const def = BUILDINGS[b.type];
      const sel = g.selectedIds.has(b.id);
      const w = Math.max(46, def.w * 22 + 6);
      const y = c.y - def.barHeight - 12;
      if (!b.complete) {
        this.drawBar(ctx, c.x - w / 2, y, w, 5, b.buildProgress, '#ffc15a', true);
        ctx.font = "700 9px 'IBM Plex Mono', ui-monospace, monospace";
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd894';
        ctx.fillText(`CONSTRUCTING ${Math.floor(b.buildProgress * 100)}%`, c.x, y - 5);
      } else {
        const ratio = b.hp / b.maxHp;
        if (!sel && ratio >= 0.999) continue;
        const col = ratio > 0.55 ? (b.team === g.localTeam ? '#7bf0ab' : '#ff6a5c') : ratio > 0.28 ? '#ffc857' : '#ff5d4b';
        this.drawBar(ctx, c.x - w / 2, y, w, 5, ratio, col, sel);
      }
    }

    // 2. Placement ghost.
    const cell = this.hoverCell();
    if (g.placingType && cell) {
      const type = g.placingType;
      const def = BUILDINGS[type];
      const valid = g.canPlace(type, cell.cx, cell.cy);
      const fill = valid ? 'rgba(88, 242, 170, 0.22)' : 'rgba(255, 90, 80, 0.28)';
      const stroke = valid ? '#7dffbe' : '#ff7a6c';
      for (let y = cell.cy; y < cell.cy + def.h; y++) {
        for (let x = cell.cx; x < cell.cx + def.w; x++) {
          const p = tileToIso(x + 0.5, y + 0.5);
          diamond(ctx, p.x, p.y, HW - 0.5, HH - 0.5, fill, stroke, 1.2);
        }
      }
      const center = tileToIso(cell.cx + def.w / 2, cell.cy + def.h / 2);
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.translate(center.x, center.y);
      this.painter.draw(ctx, type, this.game.localTeam, -0.6);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8 + 0.2 * Math.sin(this.ambient * 5);
      const rx = def.w * 29;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y + 4, rx, rx * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = "700 11px 'IBM Plex Mono', ui-monospace, monospace";
      ctx.textAlign = 'center';
      ctx.fillStyle = stroke;
      ctx.fillText(valid ? `DEPLOY ${def.name.toUpperCase()}` : 'BLOCKED', center.x, center.y - def.barHeight - 22);
      ctx.restore();
    }

    // 3. Attack-move / strike hover reticles.
    if (cell && g.attackMoveTargeting) {
      const p = tileToIso(cell.cx + 0.5, cell.cy + 0.5);
      this.drawSimpleReticle(ctx, p.x, p.y, COLORS.player.primary, 'ATTACK-MOVE');
    }
    if (cell && g.strikeTargeting) {
      this.drawStrikeReticle(ctx, cell.cx + 0.5, cell.cy + 0.5, true, null);
    }
    // 4. Subtle cursor tile diamond in normal mode.
    if (cell && !g.placingType && !g.attackMoveTargeting && !g.strikeTargeting && this.hover?.inside) {
      const p = tileToIso(cell.cx + 0.5, cell.cy + 0.5);
      if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(190, 238, 248, 0.2)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - HH);
        ctx.lineTo(p.x + HW, p.y);
        ctx.lineTo(p.x, p.y + HH);
        ctx.lineTo(p.x - HW, p.y);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawSimpleReticle(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, label: string): void {
    const pulse = 0.7 + 0.3 * Math.sin(this.ambient * 5);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -this.ambient * 22;
    ctx.beginPath();
    ctx.ellipse(x, y, 25, 12.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.ellipse(x, y, 9 * pulse, 4.5 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 32, y); ctx.lineTo(x - 16, y);
    ctx.moveTo(x + 16, y); ctx.lineTo(x + 32, y);
    ctx.moveTo(x, y - 19); ctx.lineTo(x, y - 8);
    ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 19);
    ctx.stroke();
    ctx.font = "700 10px 'IBM Plex Mono', ui-monospace, monospace";
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y - 26);
    ctx.restore();
  }

  private drawStrikeReticle(ctx: CanvasRenderingContext2D, tx: number, ty: number, pending: boolean, s: Strike | null): void {
    const iso = tileToIso(tx, ty);
    const rx = STRIKE.radius * 42;
    const ry = rx * 0.5;
    const color = pending ? '#ffcf72' : '#ffab52';
    const pulse = 0.5 + 0.5 * Math.sin(this.ambient * 6);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 146, 60, 0.055)';
    ctx.beginPath();
    ctx.ellipse(iso.x, iso.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = pending ? 2 : 2.4;
    ctx.globalAlpha = 0.85;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = pending ? this.ambient * 24 : -this.ambient * 40;
    ctx.beginPath();
    ctx.ellipse(iso.x, iso.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.5 + 0.4 * pulse;
    ctx.beginPath();
    ctx.ellipse(iso.x, iso.y, rx * 0.58, ry * 0.58, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(iso.x - rx * 1.12, iso.y); ctx.lineTo(iso.x - rx * 0.86, iso.y);
    ctx.moveTo(iso.x + rx * 0.86, iso.y); ctx.lineTo(iso.x + rx * 1.12, iso.y);
    ctx.moveTo(iso.x, iso.y - ry * 1.3); ctx.lineTo(iso.x, iso.y - ry * 0.82);
    ctx.moveTo(iso.x, iso.y + ry * 0.82); ctx.lineTo(iso.x, iso.y + ry * 1.3);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.7 + 0.3 * pulse;
    ctx.beginPath();
    ctx.arc(iso.x, iso.y, 3.2 + pulse * 1.4, 0, Math.PI * 2);
    ctx.fill();
    let label = 'ORBITAL STRIKE // SELECT VECTOR';
    if (!pending && s) {
      if (s.blastsLeft === 0) label = 'ORBITAL STRIKE // IMPACT';
      else label = `ORBITAL STRIKE // T-${Math.max(0, s.nextBlast - s.elapsed).toFixed(1)}`;
    }
    ctx.font = "700 10px 'IBM Plex Mono', ui-monospace, monospace";
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.95;
    ctx.fillText(label, iso.x, iso.y - ry - 12);
    ctx.restore();
  }

  private drawDragRect(ctx: CanvasRenderingContext2D): void {
    const r = this.dragRect;
    if (!r) return;
    const { dpr } = this;
    const x = Math.min(r.x0, r.x1);
    const y = Math.min(r.y0, r.y1);
    const w = Math.abs(r.x1 - r.x0);
    const h = Math.abs(r.y1 - r.y0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'rgba(95, 227, 255, 0.10)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(160, 240, 255, 0.9)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#a8f2ff';
    for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]] as [number, number][]) {
      ctx.fillRect(cx - 3, cy - 1, 6, 2);
      ctx.fillRect(cx - 1, cy - 3, 2, 6);
    }
  }

  // ---------------------------------------------------------------- minimap

  renderMinimap(): void {
    const c = this.mctx;
    const g = this.game;
    const map = g.map;
    const sx = MINI_W / WORLD_W;
    const sy = MINI_H / WORLD_H;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#050D15';
    c.fillRect(0, 0, MINI_W, MINI_H);
    c.globalAlpha = 0.82;
    c.drawImage(map.baseCanvas, 0, 0, MINI_W, MINI_H);
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(3, 7, 11, 0.22)';
    c.fillRect(0, 0, MINI_W, MINI_H);

    // Crystal fields that have been scouted.
    c.fillStyle = '#4DE8FF';
    for (const node of map.crystalList) {
      if (node.amount <= 0.5) continue;
      const i = idx(node.tx, node.ty);
      if (!map.seen[i]) continue;
      c.fillRect(this.tileX[i] * sx - 1.1, this.tileY[i] * sy - 1.1, 2.2, 2.2);
    }

    // Fog of war.
    const unseen = new Path2D();
    const explored = new Path2D();
    const hwm = HW * sx;
    const hhm = HH * sy;
    for (let i = 0; i < map.vis.length; i++) {
      if (map.vis[i] === 2) continue;
      const x = this.tileX[i] * sx;
      const y = this.tileY[i] * sy;
      const path = map.seen[i] ? explored : unseen;
      path.moveTo(x, y - hhm - 0.3);
      path.lineTo(x + hwm + 0.4, y);
      path.lineTo(x, y + hhm + 0.3);
      path.lineTo(x - hwm - 0.4, y);
      path.closePath();
    }
    c.fillStyle = 'rgba(4, 10, 14, 0.55)';
    c.fill(explored);
    c.fillStyle = 'rgba(3, 8, 11, 0.93)';
    c.fill(unseen);

    // Strikes.
    for (const s of g.strikes) {
      const iso = tileToIso(s.tx, s.ty);
      c.strokeStyle = '#ffb65c';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(iso.x * sx, iso.y * sy, STRIKE.radius * HW * sx * 1.5, STRIKE.radius * HH * sx * 1.5, 0, 0, Math.PI * 2);
      c.stroke();
    }

    // Buildings.
    for (const b of g.buildings) {
      if (b.dead) continue;
      if (b.team !== g.localTeam && !g.isEntityVisible(b)) continue;
      const center = tileToIso(b.tx + b.w / 2, b.ty + b.h / 2);
      const mx = center.x * sx;
      const my = center.y * sy;
      const hw = ((b.w + b.h) * HW * 0.42) * sx;
      const hh = ((b.w + b.h) * HH * 0.5) * sy;
      const pal = COLORS[b.team];
      c.beginPath();
      c.moveTo(mx, my - hh); c.lineTo(mx + hw, my); c.lineTo(mx, my + hh); c.lineTo(mx - hw, my);
      c.closePath();
      c.fillStyle = b.team === g.localTeam ? '#19D7E8' : '#FF3B4E';
      c.fill();
      c.strokeStyle = g.selectedIds.has(b.id) ? '#F2F8FA' : pal.glow;
      c.lineWidth = g.selectedIds.has(b.id) ? 1.6 : 0.9;
      c.stroke();
    }
    // Units.
    for (const u of g.units) {
      if (u.dead) continue;
      if (u.team !== g.localTeam && !g.isEntityVisible(u)) continue;
      const iso = tileToIso(u.x, u.y);
      const mx = iso.x * sx;
      const my = iso.y * sy;
      const sel = g.selectedIds.has(u.id);
      c.fillStyle = u.team === g.localTeam ? (sel ? '#F2F8FA' : '#7CF3FF') : '#FF8291';
      c.beginPath();
      c.arc(mx, my, u.type === 'harvester' ? 2.6 : sel ? 2.6 : 2.0, 0, Math.PI * 2);
      c.fill();
    }

    // Alert ping rings on the minimap.
    if (g.alerts.length) {
      for (const a of g.alerts) {
        if (a.x == null || a.y == null) continue;
        const iso = tileToIso(a.x, a.y);
        const age = 1 - Math.max(0, Math.min(1, a.remaining / Math.max(0.1, a.duration || 1)));
        const rad = 4 + age * 14;
        c.strokeStyle = a.tone === 'bad' || a.tone === 'warn' ? 'rgba(255, 194, 77, 0.75)' : 'rgba(124, 243, 255, 0.75)';
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(iso.x * sx, iso.y * sy, rad, 0, Math.PI * 2);
        c.stroke();
      }
    }

    // Camera viewport.
    const left = (this.cam.x - this.w / (2 * this.cam.zoom)) * sx;
    const right = (this.cam.x + this.w / (2 * this.cam.zoom)) * sx;
    const top = (this.cam.y - this.h / (2 * this.cam.zoom)) * sy;
    const bottom = (this.cam.y + this.h / (2 * this.cam.zoom)) * sy;
    const rx = Math.max(0, left);
    const ry = Math.max(0, top);
    const rw = Math.min(MINI_W, right) - rx;
    const rh = Math.min(MINI_H, bottom) - ry;
    if (rw > 4 && rh > 4) {
      c.fillStyle = 'rgba(25, 215, 232, 0.08)';
      c.fillRect(rx, ry, rw, rh);
      c.strokeStyle = '#7CF3FF';
      c.lineWidth = 1.4;
      c.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
    }
  }
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, hw: number, hh: number, fill: string, stroke?: string, lw = 1): void {
  ctx.beginPath();
  ctx.moveTo(x, y - hh);
  ctx.lineTo(x + hw, y);
  ctx.lineTo(x, y + hh);
  ctx.lineTo(x - hw, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}
