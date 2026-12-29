// Isometric map generation, terrain art, pathfinding and visibility.

export const MAP_W = 54;
export const MAP_H = 54;
export const TILE_W = 72;
export const TILE_H = 36;
export const HW = TILE_W / 2;
export const HH = TILE_H / 2;
export const OX = MAP_H * HW; // 1944
export const OY = HH; // 18
export const WORLD_W = (MAP_W + MAP_H) * HW; // 3888
export const WORLD_H = (MAP_W + MAP_H) * HH; // 1944

export const T_GROUND = 0;
export const T_ROCK = 1;
export const T_WATER = 2;
export const T_CRYSTAL = 3;

export interface Vec {
  x: number;
  y: number;
}

export interface CrystalNode {
  tx: number;
  ty: number;
  amount: number;
  max: number;
}

export interface VisionSource {
  x: number;
  y: number;
  radius: number;
}

export function tileToIso(tx: number, ty: number): Vec {
  return { x: OX + (tx - ty) * HW, y: OY + (tx + ty) * HH };
}

export function isoToTile(ix: number, iy: number): Vec {
  const dx = ix - OX;
  const dy = iy - OY;
  return { x: dx / TILE_W + dy / TILE_H, y: dy / TILE_H - dx / TILE_W };
}

function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

export function fbm(x: number, y: number): number {
  return smoothNoise(x, y) * 0.55 + smoothNoise(x * 2.07 + 11.3, y * 2.07 + 4.7) * 0.3 + smoothNoise(x * 4.1 + 3.1, y * 4.1 + 8.9) * 0.15;
}

export function idx(tx: number, ty: number): number {
  return ty * MAP_W + tx;
}
export function inMap(tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H;
}
export function mirrorX(x: number): number {
  return (MAP_W - 1) - x;
}
export function mirrorY(y: number): number {
  return (MAP_H - 1) - y;
}

// ---------- Map data ----------

interface FieldDef {
  x: number;
  y: number;
  rx: number;
  ry: number;
  min: number;
  max: number;
  mirrored: boolean;
}
const FIELDS: FieldDef[] = [
  { x: 12, y: 34, rx: 2.25, ry: 1.85, min: 420, max: 560, mirrored: true },
  { x: 26.5, y: 26.5, rx: 3.15, ry: 2.2, min: 680, max: 900, mirrored: false },
];

const LAKES: { x: number; y: number; rx: number; ry: number }[] = [
  { x: 27, y: 35.6, rx: 2.8, ry: 2.0 },
  { x: mirrorX(27), y: mirrorY(35.6), rx: 2.8, ry: 2.0 },
];

const ROCKS: { x: number; y: number; r: number }[] = [
  { x: 19.5, y: 28.5, r: 1.8 },
  { x: 25, y: 44.5, r: 1.7 },
  { x: 7, y: 26, r: 1.8 },
  { x: 33, y: 36.5, r: 1.6 },
  { x: 41, y: 31, r: 2.0 },
  { x: 47, y: 44, r: 1.7 },
  { x: 10.5, y: 16.5, r: 1.5 },
];

const CRYSTAL_BED_COL = ['#0F2330', '#122A38', '#173341', '#102635'];

function generateTerrain(): { terrain: Uint8Array; crystals: CrystalNode[] } {
  const terrain = new Uint8Array(MAP_W * MAP_H);
  const crystalMap = new Map<number, CrystalNode>();
  const crystalIdx = new Set<number>();

  // Crystal fields (center last so it always wins ties).
  for (const f of FIELDS) {
    const centers = f.mirrored ? [f, { ...f, x: mirrorX(f.x), y: mirrorY(f.y) }] : [f];
    for (const c of centers) {
      for (let ty = Math.floor(c.y - c.ry - 1); ty <= Math.ceil(c.y + c.ry + 1); ty++) {
        for (let tx = Math.floor(c.x - c.rx - 1); tx <= Math.ceil(c.x + c.rx + 1); tx++) {
          if (!inMap(tx, ty)) continue;
          const dx = (tx + 0.5 - c.x) / c.rx;
          const dy = (ty + 0.5 - c.y) / c.ry;
          const edge = dx * dx + dy * dy;
          const jitter = (fbm(tx * 0.73 + 20, ty * 0.73 + 7) - 0.5) * 0.42;
          if (edge > 1 + jitter) continue;
          const i = idx(tx, ty);
          if (crystalIdx.has(i)) continue;
          crystalIdx.add(i);
          const rnd = hash2(tx * 17 + 3, ty * 29 + 5);
          const max = Math.round(c.min + (c.max - c.min) * rnd);
          crystalMap.set(i, { tx, ty, amount: max, max });
        }
      }
    }
  }

  // Lakes.
  const waterIdx = new Set<number>();
  for (const l of LAKES) {
    for (let ty = Math.floor(l.y - l.ry - 2); ty <= Math.ceil(l.y + l.ry + 2); ty++) {
      for (let tx = Math.floor(l.x - l.rx - 2); tx <= Math.ceil(l.x + l.rx + 2); tx++) {
        if (!inMap(tx, ty)) continue;
        const i = idx(tx, ty);
        if (crystalIdx.has(i)) continue;
        const dx = (tx + 0.5 - l.x) / l.rx;
        const dy = (ty + 0.5 - l.y) / l.ry;
        const edge = dx * dx + dy * dy;
        const jitter = (fbm(tx * 0.9 + 50, ty * 0.9 + 31) - 0.5) * 0.34;
        if (edge < 1 + jitter) waterIdx.add(i);
      }
    }
  }

  // Rock formations, each mirrored across the map center.
  const rockIdx = new Set<number>();
  for (const r of ROCKS) {
    const centers = [
      { x: r.x, y: r.y },
      { x: mirrorX(r.x), y: mirrorY(r.y) },
    ];
    for (const c of centers) {
      for (let ty = Math.floor(c.y - r.r - 2); ty <= Math.ceil(c.y + r.r + 2); ty++) {
        for (let tx = Math.floor(c.x - r.r - 2); tx <= Math.ceil(c.x + r.r + 2); tx++) {
          if (!inMap(tx, ty)) continue;
          const i = idx(tx, ty);
          if (crystalIdx.has(i) || waterIdx.has(i)) continue;
          // Keep clear of base operating areas at the two hubs.
          const dP = Math.hypot(tx + 0.5 - 16.5, ty + 0.5 - 40.5);
          const dE = Math.hypot(tx + 0.5 - 36.5, ty + 0.5 - 12.5);
          if (dP < 4.2 || dE < 5.6) continue;
          const dx = (tx + 0.5 - c.x) / r.r;
          const dy = (ty + 0.5 - c.y) / r.r;
          const edge = dx * dx + dy * dy;
          const jitter = (fbm(tx * 1.1 + 70, ty * 1.1 + 13) - 0.5) * 0.5;
          if (edge < 1 + jitter) rockIdx.add(i);
        }
      }
    }
  }

  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = idx(tx, ty);
      if (crystalIdx.has(i)) terrain[i] = T_CRYSTAL;
      else if (waterIdx.has(i)) terrain[i] = T_WATER;
      else if (rockIdx.has(i)) terrain[i] = T_ROCK;
      else terrain[i] = T_GROUND;
    }
  }

  const crystals = [...crystalMap.values()].sort((a, b) => a.tx + a.ty - (b.tx + b.ty));
  return { terrain, crystals };
}

// ---------- Terrain pre-render ----------

function diamondPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy);
  ctx.closePath();
}

function fillDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number, fill: string | CanvasGradient) {
  diamondPath(ctx, cx, cy, hw + 0.55, hh + 0.55);
  ctx.fillStyle = fill;
  ctx.fill();
}

// Terrain palette mirrors --terr-low / --terr-mid / --terr-high in tokens.css.
const GROUND_COLS = [
  [26, 42, 39], [30, 48, 44], [36, 58, 52], [42, 68, 60], [49, 80, 71],
];
const DRY_COLS = [[58, 62, 52], [66, 66, 54], [50, 54, 46]];

function mix(a: number[], b: number[], t: number): number[] {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}
function rgb(c: number[], a = 1): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

export function buildTerrainCanvas(terrain: Uint8Array): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d')!;

  // 1. Ground tiles.
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = idx(tx, ty);
      const kind = terrain[i];
      const c = tileToIso(tx + 0.5, ty + 0.5);
      const rng = mulberry32(i * 7919 + 101);
      if (kind === T_WATER) {
        const n = fbm(tx * 0.5 + 90, ty * 0.5 + 40);
        const col = mix([8, 34, 47], [13, 54, 70], n);
        fillDiamond(ctx, c.x, c.y, HW, HH, rgb(col));
        // Ripple glints.
        ctx.strokeStyle = 'rgba(150, 225, 240, 0.13)';
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 2; k++) {
          const ox = (rng() - 0.5) * 34;
          const oy = (rng() - 0.5) * 14;
          ctx.beginPath();
          ctx.moveTo(c.x + ox - 8, c.y + oy);
          ctx.quadraticCurveTo(c.x + ox, c.y + oy - 3, c.x + ox + 8, c.y + oy);
          ctx.stroke();
        }
        continue;
      }
      if (kind === T_CRYSTAL) {
        const col = CRYSTAL_BED_COL[Math.floor(rng() * CRYSTAL_BED_COL.length)];
        fillDiamond(ctx, c.x, c.y, HW, HH, col);
        ctx.strokeStyle = 'rgba(70, 190, 210, 0.18)';
        ctx.lineWidth = 1;
        for (let k = 0; k < 2; k++) {
          const a = rng() * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(c.x + (rng() - 0.5) * 10, c.y + (rng() - 0.5) * 5);
          ctx.lineTo(c.x + Math.cos(a) * 22, c.y + Math.sin(a) * 11);
          ctx.stroke();
        }
        continue;
      }

      // Ground (rock tiles get ground base beneath them).
      const n = fbm(tx * 0.17 + 3.3, ty * 0.17 + 7.1);
      const n2 = fbm(tx * 0.42 + 31.2, ty * 0.42 + 12.8);
      const dry = Math.max(0, fbm(tx * 0.11 + 61, ty * 0.11 + 23) - 0.54) * 2.6;
      const ci = Math.min(GROUND_COLS.length - 1, Math.floor(n * GROUND_COLS.length * 0.98));
      const ci2 = Math.min(GROUND_COLS.length - 1, ci + 1);
      let col = mix(GROUND_COLS[ci], GROUND_COLS[ci2], n2);
      if (kind === T_GROUND) {
        col = mix(col, DRY_COLS[Math.floor(rng() * DRY_COLS.length)], Math.min(0.55, dry));
      } else {
        col = mix([18, 27, 26], [25, 34, 31], n2);
      }
      // Near water darker, damp shore.
      let nearWater = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (inMap(tx + dx, ty + dy) && terrain[idx(tx + dx, ty + dy)] === T_WATER) { nearWater = true; break; }
      }
      if (nearWater) col = mix(col, [20, 36, 38], 0.45);
      fillDiamond(ctx, c.x, c.y, HW, HH, rgb(col));

      if (kind === T_ROCK) continue;

      // Soft tonal patch for organic variation.
      if (rng() < 0.75) {
        const px = c.x + (rng() - 0.5) * 34;
        const py = c.y + (rng() - 0.5) * 16;
        const lighter = rng() > 0.45;
        ctx.fillStyle = lighter ? 'rgba(160, 185, 130, 0.055)' : 'rgba(0, 8, 8, 0.09)';
        ctx.beginPath();
        ctx.ellipse(px, py, 10 + rng() * 18, 4 + rng() * 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crack / contour strokes.
      if (rng() < 0.16) {
        ctx.strokeStyle = 'rgba(8, 16, 14, 0.28)';
        ctx.lineWidth = 1;
        const sx = c.x + (rng() - 0.5) * 30;
        const sy = c.y + (rng() - 0.5) * 14;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 6 + rng() * 10, sy - 1 + rng() * 4);
        ctx.lineTo(sx + 12 + rng() * 8, sy + (rng() - 0.5) * 5);
        ctx.stroke();
      }
      // Grass tufts.
      if (rng() < 0.42 && dry < 0.3) {
        const gx = c.x + (rng() - 0.5) * 44;
        const gy = c.y + (rng() - 0.5) * 20;
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(104, 140, 96, 0.42)' : 'rgba(74, 112, 82, 0.5)';
        ctx.lineWidth = 1.1;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(gx + k * 2, gy);
          ctx.lineTo(gx + k * 3 + (rng() - 0.5) * 3, gy - 4 - rng() * 4);
          ctx.stroke();
        }
      }
      // Pebbles.
      if (rng() < 0.28) {
        const px = c.x + (rng() - 0.5) * 48;
        const py = c.y + (rng() - 0.5) * 22;
        ctx.fillStyle = 'rgba(150, 158, 140, 0.22)';
        ctx.beginPath();
        ctx.ellipse(px, py, 1.6 + rng() * 2, 0.9 + rng() * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2. Worn dirt road: player base -> center -> enemy base (mirrored).
  const half = [
    [17.2, 42.6], [19.2, 37.8], [21.2, 33.2], [23.4, 29.6], [26.5, 26.5],
  ];
  const road = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [mirrorX(x), mirrorY(y)])];
  const pts = road.map(([x, y]) => tileToIso(x, y));
  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  tracePath();
  ctx.strokeStyle = 'rgba(95, 86, 64, 0.34)';
  ctx.lineWidth = 40;
  ctx.stroke();
  tracePath();
  ctx.strokeStyle = 'rgba(166, 148, 110, 0.20)';
  ctx.lineWidth = 26;
  ctx.stroke();
  tracePath();
  ctx.strokeStyle = 'rgba(30, 27, 21, 0.2)';
  ctx.lineWidth = 30;
  ctx.setLineDash([10, 16]);
  ctx.stroke();
  ctx.setLineDash([]);
  tracePath();
  ctx.strokeStyle = 'rgba(210, 190, 150, 0.16)';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 18]);
  ctx.stroke();
  ctx.setLineDash([]);

  // 3. Rock formations, sorted back-to-front.
  const rockTiles: { tx: number; ty: number }[] = [];
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (terrain[idx(tx, ty)] === T_ROCK) rockTiles.push({ tx, ty });
  rockTiles.sort((a, b) => a.tx + a.ty - (b.tx + b.ty));

  for (const { tx, ty } of rockTiles) {
    const rng = mulberry32(idx(tx, ty) * 31337 + 7);
    const base = tileToIso(tx + 0.5, ty + 0.5);
    const h = 13 + rng() * 17;
    const shrink = 0.86 + rng() * 0.1;
    const hw = HW * shrink;
    const hh = HH * shrink;

    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(base.x + 9, base.y + 4, HW * 0.96, HH * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    // Raised prism.
    const top = { x: base.x, y: base.y - h };
    const topShiftX = 2;
    const p = {
      N: [top.x - 4, top.y - hh],
      E: [top.x + hw - 2, top.y + topShiftX * 0.3],
      S: [top.x + 3, top.y + hh],
      W: [top.x - hw, top.y + topShiftX * 0.3],
      BN: [base.x, base.y - hh],
      BE: [base.x + hw, base.y],
      BS: [base.x, base.y + hh],
      BW: [base.x - hw, base.y],
    };
    const face = (a: number[], b: number[], b2: number[], a2: number[], fill: string) => {
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineTo(b2[0], b2[1]);
      ctx.lineTo(a2[0], a2[1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const shade = rng();
    // Left face (W-BW-BS-S).
    face(p.W, p.BW, p.BS, p.S, shade > 0.5 ? '#17252D' : '#1B2A32');
    // Right face (S-BS-BE-E).
    face(p.S, p.BS, p.BE, p.E, shade > 0.5 ? '#2A3B45' : '#31444E');
    // Top face.
    ctx.beginPath();
    ctx.moveTo(p.N[0], p.N[1]);
    ctx.lineTo(p.E[0], p.E[1]);
    ctx.lineTo(p.S[0], p.S[1]);
    ctx.lineTo(p.W[0], p.W[1]);
    ctx.closePath();
    const tg = ctx.createLinearGradient(p.W[0], p.N[1], p.E[0], p.S[1]);
    tg.addColorStop(0, shade > 0.5 ? '#62757D' : '#546870');
    tg.addColorStop(1, '#3A4B53');
    ctx.fillStyle = tg;
    ctx.fill();
    // Top highlight / cracks.
    ctx.strokeStyle = 'rgba(190, 205, 190, 0.2)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(p.W[0] + 6, p.W[1]);
    ctx.lineTo(p.N[0], p.N[1] + 3);
    ctx.lineTo(p.E[0] - 6, p.E[1]);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(16, 24, 24, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.N[0] * 0.6 + p.S[0] * 0.4, p.N[1] * 0.6 + p.S[1] * 0.4);
    ctx.lineTo(p.N[0] * 0.35 + p.S[0] * 0.65 + (rng() - 0.5) * 14, p.N[1] * 0.35 + p.S[1] * 0.65);
    ctx.stroke();
    // Small satellite boulder.
    if (rng() < 0.7) {
      const bx = base.x + (rng() - 0.5) * 28;
      const by = base.y + 6 + rng() * 5;
      const bw = 8 + rng() * 7;
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath();
      ctx.ellipse(bx + 3, by + bw * 0.38, bw * 1.1, bw * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2b3635';
      ctx.beginPath();
      ctx.ellipse(bx, by, bw, bw * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4e5a55';
      ctx.beginPath();
      ctx.ellipse(bx - 1.5, by - bw * 0.2, bw * 0.72, bw * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Map edge survey border.
  const corners = [
    tileToIso(0, 0), tileToIso(MAP_W, 0), tileToIso(MAP_W, MAP_H), tileToIso(0, MAP_H),
  ];
  ctx.strokeStyle = 'rgba(126, 211, 224, 0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();

  // 5. Subtle overall grain/vignette.
  const vg = ctx.createRadialGradient(OX, WORLD_H / 2, 600, OX, WORLD_H / 2, 1900);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(3, 7, 11, 0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  return canvas;
}

// ---------- Runtime map ----------

export interface PassablePos extends Vec {
  tx: number;
  ty: number;
}

export class GameMap {
  readonly W = MAP_W;
  readonly H = MAP_H;
  terrain: Uint8Array;
  readonly crystal: Map<number, CrystalNode>;
  readonly crystalList: CrystalNode[];
  waterTiles: number[] = [];
  readonly occ: Int32Array;
  readonly seen: Uint8Array;
  readonly vis: Uint8Array;
  readonly baseCanvas: HTMLCanvasElement;
  version = 0;
  // Reusable A* scratch buffers: pathfinding does not allocate per call.
  private pfG = new Float32Array(MAP_W * MAP_H);
  private pfCame = new Int32Array(MAP_W * MAP_H);
  private pfStamp = new Int32Array(MAP_W * MAP_H);
  private pfClosed = new Int32Array(MAP_W * MAP_H);
  private pfHeapNode = new Int32Array(MAP_W * MAP_H * 8 + 8);
  private pfHeapKey = new Float32Array(MAP_W * MAP_H * 8 + 8);
  private pfGen = 0;

  constructor() {
    const gen = generateTerrain();
    this.terrain = gen.terrain;
    this.crystalList = gen.crystals;
    this.crystal = new Map();
    for (const c of gen.crystals) this.crystal.set(idx(c.tx, c.ty), c);
    for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (this.terrain[idx(tx, ty)] === T_WATER) this.waterTiles.push(idx(tx, ty));
    this.occ = new Int32Array(MAP_W * MAP_H);
    this.seen = new Uint8Array(MAP_W * MAP_H);
    this.vis = new Uint8Array(MAP_W * MAP_H);
    this.baseCanvas = buildTerrainCanvas(this.terrain);
  }

  reset(): void {
    this.occ.fill(0);
    this.seen.fill(0);
    this.vis.fill(0);
    for (const c of this.crystalList) c.amount = c.max;
    this.version++;
  }

  inBounds(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H;
  }

  kindAt(tx: number, ty: number): number {
    if (!this.inBounds(tx, ty)) return T_ROCK;
    return this.terrain[idx(tx, ty)];
  }

  /** Blocked for movement (terrain or a building). */
  blockedAt(tx: number, ty: number): boolean {
    if (!this.inBounds(tx, ty)) return true;
    const i = idx(tx, ty);
    const t = this.terrain[i];
    if (t === T_ROCK || t === T_WATER) return true;
    return this.occ[i] !== 0;
  }

  blockedAtFrac(x: number, y: number): boolean {
    return this.blockedAt(Math.floor(x), Math.floor(y));
  }

  setOcc(tx: number, ty: number, w: number, h: number, id: number): void {
    for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) if (this.inBounds(x, y)) this.occ[idx(x, y)] = id + 1;
    this.version++;
  }

  clearOcc(tx: number, ty: number, w: number, h: number): void {
    for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) if (this.inBounds(x, y)) this.occ[idx(x, y)] = 0;
    this.version++;
  }

  crystalAt(tx: number, ty: number): CrystalNode | undefined {
    const c = this.crystal.get(idx(tx, ty));
    return c && c.amount > 0 ? c : undefined;
  }

  nearestCrystal(x: number, y: number): CrystalNode | null {
    let best: CrystalNode | null = null;
    let bestD = Infinity;
    for (const c of this.crystalList) {
      if (c.amount <= 0.5) continue;
      const d = (c.tx + 0.5 - x) ** 2 + (c.ty + 0.5 - y) ** 2;
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  nearestPassable(x: number, y: number, maxR = 10): PassablePos | null {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let r = 0; r <= maxR; r++) {
      let best: PassablePos | null = null;
      let bestD = Infinity;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = cx + dx;
          const ty = cy + dy;
          if (this.blockedAt(tx, ty)) continue;
          const px = tx + 0.5;
          const py = ty + 0.5;
          const d = (px - x) ** 2 + (py - y) ** 2;
          if (d < bestD) { bestD = d; best = { x: px, y: py, tx, ty }; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  computeVision(sources: VisionSource[]): void {
    this.vis.fill(0);
    for (const s of sources) {
      const r = s.radius;
      const r2 = r * r;
      const minX = Math.max(0, Math.floor(s.x - r));
      const maxX = Math.min(MAP_W - 1, Math.ceil(s.x + r));
      const minY = Math.max(0, Math.floor(s.y - r));
      const maxY = Math.min(MAP_H - 1, Math.ceil(s.y + r));
      for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
          const dx = tx + 0.5 - s.x;
          const dy = ty + 0.5 - s.y;
          if (dx * dx + dy * dy <= r2) {
            const i = idx(tx, ty);
            this.vis[i] = 2;
            this.seen[i] = 1;
          }
        }
      }
    }
  }

  visibleAt(x: number, y: number): boolean {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (!this.inBounds(tx, ty)) return false;
    return this.vis[idx(tx, ty)] === 2;
  }

  /** A* pathfinding on the tile grid. Returns waypoints in fractional tile coords. */
  findPath(sx: number, sy: number, gx: number, gy: number): Vec[] | null {
    let stx = Math.floor(sx);
    let sty = Math.floor(sy);
    stx = Math.max(0, Math.min(MAP_W - 1, stx));
    sty = Math.max(0, Math.min(MAP_H - 1, sty));
    let gtx = Math.floor(gx);
    let gty = Math.floor(gy);
    if (!this.inBounds(gtx, gty) || this.blockedAt(gtx, gty)) {
      const np = this.nearestPassable(gx, gy, 7);
      if (!np) return null;
      gtx = np.tx;
      gty = np.ty;
    }
    if (stx === gtx && sty === gty) return [{ x: gtx + 0.5, y: gty + 0.5 }];

    const gen = ++this.pfGen;
    const gScore = this.pfG;
    const came = this.pfCame;
    const stamp = this.pfStamp;
    const closed = this.pfClosed;
    const hNode = this.pfHeapNode;
    const hKey = this.pfHeapKey;
    let hs = 0;
    const start = idx(stx, sty);
    const goal = idx(gtx, gty);
    const heur = (i: number) => {
      const x = i % MAP_W;
      const y = (i / MAP_W) | 0;
      const dx = Math.abs(x - gtx);
      const dy = Math.abs(y - gty);
      return Math.max(dx, dy) + 0.41421356 * Math.min(dx, dy);
    };
    const push = (i: number, f: number) => {
      let c = hs++;
      hNode[c] = i;
      hKey[c] = f;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (hKey[p] <= hKey[c]) break;
        const tn = hNode[p]; hNode[p] = hNode[c]; hNode[c] = tn;
        const tf = hKey[p]; hKey[p] = hKey[c]; hKey[c] = tf;
        c = p;
      }
    };
    const pop = () => {
      const top = hNode[0];
      const n = --hs;
      if (n > 0) {
        hNode[0] = hNode[n];
        hKey[0] = hKey[n];
        let p = 0;
        for (;;) {
          const l = p * 2 + 1;
          if (l >= n) break;
          const r = l + 1;
          let m = l;
          if (r < n && hKey[r] < hKey[l]) m = r;
          if (hKey[p] <= hKey[m]) break;
          const tn = hNode[p]; hNode[p] = hNode[m]; hNode[m] = tn;
          const tf = hKey[p]; hKey[p] = hKey[m]; hKey[m] = tf;
          p = m;
        }
      }
      return top;
    };
    gScore[start] = 0;
    stamp[start] = gen;
    came[start] = -1;
    push(start, heur(start));
    let found = false;
    while (hs > 0) {
      const cur = pop();
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      if (cur === goal) { found = true; break; }
      const cx = cur % MAP_W;
      const cy = (cur / MAP_W) | 0;
      const gCur = gScore[cur];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (!this.inBounds(nx, ny)) continue;
          const ni = idx(nx, ny);
          if (closed[ni] === gen) continue;
          if (ni !== goal && this.blockedAt(nx, ny)) continue;
          if (dx !== 0 && dy !== 0) {
            if (this.blockedAt(cx + dx, cy) || this.blockedAt(cx, cy + dy)) continue;
          }
          const step = dx !== 0 && dy !== 0 ? 1.41421356 : 1;
          const tent = gCur + step;
          if (stamp[ni] !== gen || tent < gScore[ni]) {
            gScore[ni] = tent;
            came[ni] = cur;
            stamp[ni] = gen;
            push(ni, tent + heur(ni) * 1.001);
          }
        }
      }
    }
    if (!found) return null;

    const cells: number[] = [];
    let c = goal;
    while (c !== -1) { cells.push(c); c = came[c]; }
    cells.reverse();
    const raw: Vec[] = cells.map((i) => ({ x: (i % MAP_W) + 0.5, y: ((i / MAP_W) | 0) + 0.5 }));

    // String-pull smoothing with clear-line checks.
    const clearLine = (a: Vec, b: Vec): boolean => {
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(dist * 4));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        if (this.blockedAt(Math.floor(x), Math.floor(y))) return false;
      }
      return true;
    };
    const out: Vec[] = [];
    let anchor = 0;
    while (anchor < raw.length - 1) {
      let next = anchor + 1;
      for (let j = raw.length - 1; j > anchor + 1; j--) {
        if (clearLine(raw[anchor], raw[j])) { next = j; break; }
      }
      out.push(raw[next]);
      anchor = next;
    }
    return out;
  }
}
