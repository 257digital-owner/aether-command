// Isometric structure sprites, drawn with canvas vectors.

import { COLORS, type Team, type BuildingTypeId } from './data';

const HW = 36;
const HH = 18;

export interface Palette {
  primary: string;
  secondary: string;
  dark: string;
  glow: string;
  warm: string;
  hullTop: string;
  hullLeft: string;
  hullRight: string;
  hullTrim: string;
  hullDark: string;
  pad: string;
}

interface P { x: number; y: number }

function pt(dx: number, dy: number, z = 0): P {
  return { x: (dx - dy) * HW, y: (dx + dy) * HH - z };
}
function poly(ctx: CanvasRenderingContext2D, pts: P[], fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function line(ctx: CanvasRenderingContext2D, a: P, b: P, color: string, w = 1.4) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}
function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class StructurePainter {
  ambient = 0;

  draw(ctx: CanvasRenderingContext2D, type: BuildingTypeId, team: Team, turretAngle = -0.6): void {
    const pal = COLORS[team] as Palette;
    ctx.lineJoin = 'round';
    switch (type) {
      case 'hub': this.hub(ctx, pal); break;
      case 'power': this.power(ctx, pal); break;
      case 'refinery': this.refinery(ctx, pal); break;
      case 'barracks': this.barracks(ctx, pal); break;
      case 'factory': this.factory(ctx, pal); break;
      case 'radar': this.radar(ctx, pal); break;
      case 'turret': this.turret(ctx, pal, turretAngle); break;
    }
  }

  // ---------- primitives ----------

  private pad(ctx: CanvasRenderingContext2D, pal: Palette, w: number, h: number): void {
    const a = w / 2 + 0.22;
    const b = h / 2 + 0.22;
    poly(ctx, [pt(-a + 0.25, -b + 0.2, 0), pt(a + 0.25, -b + 0.2, 0), pt(a + 0.25, b + 0.2, 0), pt(-a + 0.25, b + 0.2, 0)], 'rgba(0,0,0,0.36)');
    const a2 = w / 2 - 0.08;
    const b2 = h / 2 - 0.08;
    const quad = [pt(-a2, -b2), pt(a2, -b2), pt(a2, b2), pt(-a2, b2)];
    poly(ctx, quad, 'rgba(7,13,16,0.86)');
    ctx.beginPath();
    ctx.moveTo(quad[0].x, quad[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(quad[i].x, quad[i].y);
    ctx.closePath();
    ctx.strokeStyle = pal.primary + '66';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    const inset = 0.26;
    const q2 = [pt(-a2 + inset, -b2 + inset * 0.05), pt(a2 - inset, -b2 + inset * 0.05), pt(a2 - inset, b2 - inset * 0.05), pt(-a2 + inset, b2 - inset * 0.05)];
    ctx.beginPath();
    ctx.moveTo(q2[0].x, q2[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q2[i].x, q2[i].y);
    ctx.closePath();
    ctx.strokeStyle = pal.hullTrim + '40';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Corner accents.
    for (const [cx, cy] of [[-a2, -b2], [a2, -b2], [a2, b2], [-a2, b2]] as [number, number][]) {
      const p = pt(cx, cy);
      circle(ctx, p.x, p.y, 1.7, pal.primary + 'cc');
    }
  }

  private prism(ctx: CanvasRenderingContext2D, ox: number, oy: number, wT: number, hT: number, h: number, pal: Palette, z0 = 0, topCol?: string): void {
    const n = pt(ox - wT / 2, oy - hT / 2, z0 + h);
    const e = pt(ox + wT / 2, oy - hT / 2, z0 + h);
    const s = pt(ox + wT / 2, oy + hT / 2, z0 + h);
    const w = pt(ox - wT / 2, oy + hT / 2, z0 + h);
    const bw = pt(ox - wT / 2, oy + hT / 2, z0);
    const bs = pt(ox + wT / 2, oy + hT / 2, z0);
    const be = pt(ox + wT / 2, oy - hT / 2, z0);
    // Shadowed faces.
    poly(ctx, [w, s, bs, bw], pal.hullLeft);
    poly(ctx, [s, e, be, bs], pal.hullRight);
    // Top face with a subtle sheen.
    poly(ctx, [n, e, s, w], topCol ?? pal.hullTop);
    const grad = ctx.createLinearGradient(n.x, n.y, s.x, s.y);
    grad.addColorStop(0, 'rgba(255,255,255,0.10)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.16)');
    poly(ctx, [n, e, s, w], grad);
    ctx.beginPath();
    ctx.moveTo(n.x, n.y);
    ctx.lineTo(e.x, e.y);
    ctx.lineTo(s.x, s.y);
    ctx.lineTo(w.x, w.y);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(195,228,238,0.22)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Edge highlight on the front corner.
    line(ctx, s, bs, 'rgba(0,0,0,0.35)', 1.2);
  }

  /** Coloured panels on the two visible vertical faces. */
  private facePanel(ctx: CanvasRenderingContext2D, ox: number, oy: number, wT: number, hT: number, side: 'left' | 'right', z0: number, z1: number, t0: number, t1: number, color: string): void {
    const at = (t: number, z: number): P => {
      if (side === 'left') return pt(lerp(ox - wT / 2, ox + wT / 2, t), oy + hT / 2, z);
      return pt(ox + wT / 2, lerp(oy + hT / 2, oy - hT / 2, t), z);
    };
    poly(ctx, [at(t0, z1), at(t1, z1), at(t1, z0), at(t0, z0)], color);
  }

  private topPanel(ctx: CanvasRenderingContext2D, ox: number, oy: number, wT: number, hT: number, z: number, color: string): void {
    poly(ctx, [pt(ox - wT / 2, oy - hT / 2, z), pt(ox + wT / 2, oy - hT / 2, z), pt(ox + wT / 2, oy + hT / 2, z), pt(ox - wT / 2, oy + hT / 2, z)], color);
  }

  private tower(ctx: CanvasRenderingContext2D, ox: number, oy: number, rTiles: number, height: number, pal: Palette, z0 = 0, kind: 'cooling' | 'tank' = 'cooling'): void {
    const base = pt(ox, oy, z0);
    const rx = rTiles * 50.9;
    const ry = rTiles * 25.45;
    const topY = base.y - height;
    const grad = ctx.createLinearGradient(base.x - rx, 0, base.x + rx, 0);
    grad.addColorStop(0, pal.hullLeft);
    grad.addColorStop(0.32, pal.hullRight);
    grad.addColorStop(0.58, pal.hullTrim);
    grad.addColorStop(0.8, pal.hullRight);
    grad.addColorStop(1, pal.hullLeft);
    ctx.beginPath();
    ctx.moveTo(base.x - rx, topY);
    ctx.lineTo(base.x - rx, base.y);
    ctx.ellipse(base.x, base.y, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(base.x + rx, topY);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    // Banding rings.
    ctx.strokeStyle = 'rgba(8,14,17,0.36)';
    ctx.lineWidth = 1.2;
    for (const k of [0.34, 0.66]) {
      const yy = lerp(base.y, topY, k);
      ctx.beginPath();
      ctx.ellipse(base.x, yy, rx, ry, 0, 0.05, Math.PI - 0.05);
      ctx.stroke();
    }
    // Top rim.
    ctx.beginPath();
    ctx.ellipse(base.x, topY, rx * 1.06, ry * 1.06, 0, 0, Math.PI * 2);
    ctx.fillStyle = kind === 'cooling' ? pal.hullTrim : pal.hullTop;
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,232,240,0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (kind === 'cooling') {
      const pulse = 0.78 + 0.22 * Math.sin(this.ambient * 2.4 + ox * 3);
      ctx.beginPath();
      ctx.ellipse(base.x, topY, rx * 0.68, ry * 0.68, 0, 0, Math.PI * 2);
      ctx.fillStyle = pal.dark;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(base.x, topY, rx * 0.52 * pulse, ry * 0.52 * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = pal.primary;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(base.x, topY - 1, rx * 0.26 * pulse, ry * 0.26 * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = pal.glow;
      ctx.fill();
      // Rising steam wisps.
      for (let i = 0; i < 2; i++) {
        const phase = (this.ambient * 0.4 + i * 0.5 + ox) % 1;
        ctx.globalAlpha = (1 - phase) * 0.14;
        ctx.beginPath();
        ctx.ellipse(base.x + Math.sin(phase * 5 + i) * 7, topY - 8 - phase * 26, 8 + phase * 12, 5 + phase * 7, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#e8f6f8';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.beginPath();
      ctx.ellipse(base.x, topY - 1.5, rx * 0.7, ry * 0.7, 0, 0, Math.PI * 2);
      ctx.fillStyle = pal.primary + '99';
      ctx.fill();
      circle(ctx, base.x, topY - 2, 2.2, pal.glow);
    }
  }

  private led(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, phase = 0, r = 2.1): void {
    const p = 0.55 + 0.45 * Math.sin(this.ambient * 3 + phase);
    circle(ctx, x, y, r * 2.6, color + '22');
    circle(ctx, x, y, r * (0.75 + 0.25 * p), color);
  }

  // ---------- Hub ----------

  private hub(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.pad(ctx, pal, 3, 3);
    // Rear annex.
    this.prism(ctx, -0.55, -0.62, 1.45, 1.1, 19, pal, 0);
    this.topPanel(ctx, -0.55, -0.62, 0.9, 0.6, 19, pal.hullTrim + '55');
    // Main block.
    this.prism(ctx, 0.08, 0.28, 2.15, 1.62, 26, pal, 0);
    this.facePanel(ctx, 0.08, 0.28, 2.15, 1.62, 'right', 20, 24, 0.1, 0.9, pal.primary);
    this.facePanel(ctx, 0.08, 0.28, 2.15, 1.62, 'left', 7, 11, 0.16, 0.84, pal.dark);
    for (let i = 0; i < 5; i++) {
      const t = 0.22 + i * 0.13;
      const a = pt(0.08 - 2.15 / 2, 0.28 + 1.62 / 2, 9);
      void a;
      const p1 = pt(lerp(0.08 - 2.15 / 2, 0.08 + 2.15 / 2, t), 0.28 + 1.62 / 2, 9.8);
      const p2 = pt(lerp(0.08 - 2.15 / 2, 0.08 + 2.15 / 2, t + 0.055), 0.28 + 1.62 / 2, 9.8);
      line(ctx, p1, p2, pal.glow, 2.2);
    }
    // Upper deck.
    this.prism(ctx, 0.04, 0.2, 1.45, 1.08, 9, pal, 26, pal.hullTrim);
    this.topPanel(ctx, 0.04, 0.2, 0.9, 0.64, 35, pal.dark + 'aa');
    // Command tower.
    this.prism(ctx, -0.22, -0.08, 0.82, 0.76, 22, pal, 35);
    this.prism(ctx, -0.22, -0.08, 1.0, 0.92, 4, pal, 57, pal.hullTrim);
    this.facePanel(ctx, -0.22, -0.08, 0.82, 0.76, 'right', 40, 54, 0.3, 0.7, pal.primary + 'cc');
    this.facePanel(ctx, -0.22, -0.08, 0.82, 0.76, 'left', 44, 50, 0.25, 0.75, pal.glow);
    for (let i = 0; i < 3; i++) {
      const p = pt(-0.22 + 0.82 / 2, lerp(-0.08 + 0.76 / 2, -0.08 - 0.76 / 2, 0.3 + i * 0.18), 37.5);
      circle(ctx, p.x, p.y, 1.6, pal.warm);
    }
    // Tower roof, dish and mast.
    const top = pt(-0.22, -0.08, 61);
    line(ctx, { x: top.x, y: top.y }, { x: top.x - 2, y: top.y - 8 }, pal.hullTrim, 2.2);
    const dishY = top.y - 12;
    ctx.save();
    ctx.translate(top.x - 2, dishY);
    ctx.rotate(-0.3 + Math.sin(this.ambient * 0.55) * 0.16);
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 5.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.hullTrim;
    ctx.fill();
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 3.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.dark;
    ctx.fill();
    line(ctx, { x: 0, y: 0 }, { x: 7, y: -5 }, pal.glow, 1.3);
    circle(ctx, 7, -5, 1.6, pal.glow);
    ctx.restore();
    // Antenna.
    line(ctx, { x: top.x + 26, y: top.y + 10 }, { x: top.x + 26, y: top.y - 12 }, pal.hullTrim, 1.5);
    this.led(ctx, top.x + 26, top.y - 13, pal.primary, 0, 2);
    this.led(ctx, top.x - 30, top.y + 14, pal.warm, 1.3, 1.7);
  }

  // ---------- Fusion Plant ----------

  private power(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.pad(ctx, pal, 2, 2);
    this.tower(ctx, -0.48, -0.42, 0.34, 30, pal);
    this.tower(ctx, 0.44, -0.5, 0.29, 25, pal);
    // Turbine hall.
    this.prism(ctx, -0.06, 0.44, 1.38, 0.84, 13, pal, 0);
    this.facePanel(ctx, -0.06, 0.44, 1.38, 0.84, 'right', 8, 11, 0.1, 0.66, pal.primary);
    this.facePanel(ctx, -0.06, 0.44, 1.38, 0.84, 'right', 3, 6, 0.72, 0.9, pal.warm);
    this.facePanel(ctx, -0.06, 0.44, 1.38, 0.84, 'left', 4, 9.5, 0.25, 0.8, pal.dark);
    for (let i = 0; i < 3; i++) {
      const t = 0.34 + i * 0.17;
      const p1 = pt(lerp(-0.06 - 0.69, -0.06 + 0.69, t), 0.44 + 0.42, 7);
      const p2 = pt(lerp(-0.06 - 0.69, -0.06 + 0.69, t + 0.08), 0.44 + 0.42, 7);
      line(ctx, p1, p2, pal.glow, 2.4);
    }
    this.topPanel(ctx, -0.06, 0.44, 0.92, 0.46, 13, pal.hullTrim + '66');
    // Feed pipes between towers and hall.
    const a = pt(-0.48, -0.18, 4);
    const b = pt(-0.36, 0.2, 8);
    line(ctx, a, b, pal.hullTrim, 3);
    const c = pt(0.44, -0.26, 9);
    const d = pt(0.28, 0.18, 10);
    line(ctx, c, d, pal.primary + 'aa', 2.2);
    this.led(ctx, pt(-0.55, 0.8).x, pt(-0.55, 0.8).y - 6, pal.warm, 0.4, 1.8);
  }

  // ---------- Refinery ----------

  private refinery(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.pad(ctx, pal, 3, 2);
    // Storage tanks (back).
    this.tower(ctx, -0.76, -0.34, 0.33, 27, pal, 0, 'tank');
    this.tower(ctx, -0.16, -0.5, 0.25, 22, pal, 0, 'tank');
    // Main processing hall.
    this.prism(ctx, 0.38, -0.16, 1.72, 1.05, 17, pal, 0);
    this.facePanel(ctx, 0.38, -0.16, 1.72, 1.05, 'right', 11, 15, 0.1, 0.84, pal.primary);
    this.facePanel(ctx, 0.38, -0.16, 1.72, 1.05, 'right', 3, 8.5, 0.2, 0.38, pal.warm);
    this.facePanel(ctx, 0.38, -0.16, 1.72, 1.05, 'right', 3, 8.5, 0.5, 0.68, pal.warm);
    this.topPanel(ctx, 0.42, -0.2, 1.0, 0.5, 17, pal.hullTrim + '55');
    // Intake hopper (front-left).
    this.prism(ctx, -0.42, 0.38, 0.96, 0.7, 9, pal, 0, pal.hullTop);
    this.topPanel(ctx, -0.42, 0.38, 0.62, 0.4, 9, pal.dark);
    // Glowing crystal hopper contents.
    const hp = pt(-0.42, 0.38, 12);
    const shimmer = 0.8 + 0.2 * Math.sin(this.ambient * 3.1);
    poly(ctx, [{ x: hp.x - 9, y: hp.y + 2 }, { x: hp.x - 3, y: hp.y - 7 * shimmer }, { x: hp.x + 2, y: hp.y + 1 }, { x: hp.x + 7, y: hp.y - 5 * shimmer }, { x: hp.x + 10, y: hp.y + 3 }], pal.primary);
    circle(ctx, hp.x, hp.y - 2, 2.2, pal.glow);
    // Loading bay (front-right).
    this.prism(ctx, 0.55, 0.48, 1.2, 0.56, 8, pal, 0);
    this.facePanel(ctx, 0.55, 0.48, 1.2, 0.56, 'right', 2, 6.2, 0.18, 0.82, '#0a1418');
    this.facePanel(ctx, 0.55, 0.48, 1.2, 0.56, 'right', 6.3, 7.6, 0.12, 0.88, pal.warm);
    this.facePanel(ctx, 0.55, 0.48, 1.2, 0.56, 'right', 3.2, 5, 0.22, 0.34, pal.primary);
    this.facePanel(ctx, 0.55, 0.48, 1.2, 0.56, 'right', 3.2, 5, 0.66, 0.78, pal.primary);
    // Dock guide chevrons on the ground.
    for (let i = 0; i < 2; i++) {
      const g = pt(0.15, 1.28 + i * 0.26, 0);
      ctx.strokeStyle = pal.warm + (i === 0 ? '99' : '55');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(g.x - 13, g.y - 4);
      ctx.lineTo(g.x, g.y + 3);
      ctx.lineTo(g.x + 13, g.y - 4);
      ctx.stroke();
    }
    // Crane / pipe arm.
    const base = pt(0.92, -0.45, 17);
    const armTop = { x: base.x + 2, y: base.y - 17 };
    const armEnd = pt(-0.42, 0.32, 24);
    line(ctx, base, armTop, pal.hullTrim, 3);
    line(ctx, armTop, armEnd, pal.hullTrim, 2.6);
    line(ctx, armEnd, { x: armEnd.x, y: armEnd.y + 8 }, pal.primary, 1.8);
    circle(ctx, armEnd.x, armEnd.y + 9, 2, pal.glow);
    const topA = pt(-0.76, -0.34, 28);
    line(ctx, { x: topA.x, y: topA.y }, { x: armTop.x, y: armTop.y }, pal.hullTrim + 'aa', 1.4);
    this.led(ctx, pt(0.95, 0.78).x, pt(0.95, 0.78).y - 6, pal.warm, 0.9, 1.8);
  }

  // ---------- Barracks ----------

  private barracks(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.pad(ctx, pal, 2, 2);
    // Side supply crates.
    this.prism(ctx, -0.62, 0.42, 0.38, 0.42, 5, pal, 0, pal.hullTrim + '99');
    this.prism(ctx, -0.58, -0.1, 0.34, 0.36, 8, pal, 0, pal.hullTrim);
    // Main block.
    this.prism(ctx, 0.08, -0.08, 1.42, 1.2, 15, pal, 0);
    this.prism(ctx, 0.06, -0.08, 1.04, 0.86, 6, pal, 15, pal.hullTrim);
    this.facePanel(ctx, 0.08, -0.08, 1.42, 1.2, 'right', 10, 13.4, 0.12, 0.86, pal.primary);
    this.facePanel(ctx, 0.08, -0.08, 1.42, 1.2, 'right', 4.5, 8, 0.16, 0.28, pal.dark);
    this.facePanel(ctx, 0.08, -0.08, 1.42, 1.2, 'right', 4.5, 8, 0.62, 0.74, pal.dark);
    this.topPanel(ctx, 0.06, -0.08, 0.66, 0.5, 21, pal.dark + '88');
    // Entrance block.
    this.prism(ctx, 0.14, 0.62, 0.74, 0.44, 12, pal, 0);
    this.facePanel(ctx, 0.14, 0.62, 0.74, 0.44, 'right', 1.2, 9.4, 0.28, 0.72, '#091216');
    this.facePanel(ctx, 0.14, 0.62, 0.74, 0.44, 'right', 9.6, 11.2, 0.14, 0.86, pal.primary);
    this.facePanel(ctx, 0.14, 0.62, 0.74, 0.44, 'right', 1.5, 3.2, 0.38, 0.62, pal.glow + '66');
    // Antenna and banner.
    const mastBase = pt(-0.5, -0.52, 21);
    line(ctx, mastBase, { x: mastBase.x, y: mastBase.y - 23 }, pal.hullTrim, 1.8);
    const wave = Math.sin(this.ambient * 3.2) * 2.2;
    poly(ctx, [{ x: mastBase.x, y: mastBase.y - 22 }, { x: mastBase.x + 17, y: mastBase.y - 17 + wave }, { x: mastBase.x, y: mastBase.y - 11 }], pal.primary);
    this.led(ctx, mastBase.x, mastBase.y - 24, pal.warm, 0.3, 1.9);
    this.led(ctx, pt(0.42, 0.86).x, pt(0.42, 0.86).y - 6.4, pal.glow, 1.1, 1.7);
  }

  // ---------- War Factory ----------

  private factory(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.pad(ctx, pal, 3, 2);
    // Exhaust stack (back-left).
    this.prism(ctx, -0.94, -0.18, 0.48, 0.52, 35, pal, 0);
    this.prism(ctx, -0.94, -0.18, 0.58, 0.62, 3, pal, 35, pal.hullTrim);
    // Hall.
    this.prism(ctx, 0.22, -0.14, 2.22, 1.12, 22, pal, 0);
    this.facePanel(ctx, 0.22, -0.14, 2.22, 1.12, 'right', 16, 20.2, 0.08, 0.92, pal.primary);
    this.topPanel(ctx, 0.26, -0.16, 1.42, 0.62, 22, pal.hullTrim + '66');
    // Skylights.
    for (let i = 0; i < 3; i++) {
      this.topPanel(ctx, 0.0 + i * 0.5, -0.14, 0.24, 0.4, 22.6, pal.primary + 'cc');
    }
    // Exit bay.
    this.prism(ctx, 0.22, 0.5, 1.78, 0.58, 12, pal, 0);
    this.facePanel(ctx, 0.22, 0.5, 1.78, 0.58, 'right', 1, 9.2, 0.16, 0.84, '#091216');
    for (let i = 0; i < 7; i++) {
      this.facePanel(ctx, 0.22, 0.5, 1.78, 0.58, 'right', 9.6, 11.2, 0.16 + i * 0.098, 0.16 + i * 0.098 + 0.05, i % 2 === 0 ? pal.warm : '#0b1216');
    }
    this.facePanel(ctx, 0.22, 0.5, 1.78, 0.58, 'right', 1.3, 3.2, 0.36, 0.44, pal.primary);
    this.facePanel(ctx, 0.22, 0.5, 1.78, 0.58, 'right', 1.3, 3.2, 0.56, 0.64, pal.primary);
    // Exit ramp chevrons.
    for (let i = 0; i < 2; i++) {
      const g = pt(0.1, 1.25 + i * 0.27, 0);
      ctx.strokeStyle = pal.primary + (i === 0 ? '99' : '55');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(g.x - 14, g.y - 4);
      ctx.lineTo(g.x, g.y + 3);
      ctx.lineTo(g.x + 14, g.y - 4);
      ctx.stroke();
    }
    // Steam.
    const top = pt(-0.94, -0.18, 39);
    for (let i = 0; i < 2; i++) {
      const phase = (this.ambient * 0.33 + i * 0.5) % 1;
      ctx.globalAlpha = (1 - phase) * 0.12;
      ctx.beginPath();
      ctx.ellipse(top.x + Math.sin(phase * 5 + i) * 8, top.y - 6 - phase * 22, 7 + phase * 11, 4.5 + phase * 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#e8f6f8';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.led(ctx, pt(0.72, 0.8).x, pt(0.72, 0.8).y - 5.6, pal.warm, 0.6, 1.8);
  }

  // ---------- Radar Uplink ----------

  private radar(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.pad(ctx, pal, 2, 2);
    // Base.
    this.prism(ctx, 0.04, 0.24, 1.32, 1.02, 11, pal, 0);
    this.facePanel(ctx, 0.04, 0.24, 1.32, 1.02, 'right', 6.2, 9.4, 0.12, 0.86, pal.primary);
    this.facePanel(ctx, 0.04, 0.24, 1.32, 1.02, 'right', 2.2, 4.8, 0.22, 0.34, pal.dark);
    this.facePanel(ctx, 0.04, 0.24, 1.32, 1.02, 'right', 2.2, 4.8, 0.66, 0.78, pal.dark);
    // Tower.
    this.prism(ctx, 0.0, 0.06, 0.62, 0.56, 23, pal, 11);
    this.prism(ctx, 0.0, 0.06, 0.86, 0.76, 3, pal, 34, pal.hullTrim);
    this.facePanel(ctx, 0.0, 0.06, 0.62, 0.56, 'right', 20, 28, 0.3, 0.7, pal.glow + 'bb');
    // Dish assembly.
    const mast = pt(0.0, 0.06, 37);
    const cy = mast.y - 15;
    line(ctx, { x: mast.x, y: mast.y }, { x: mast.x, y: cy + 4 }, pal.hullTrim, 2.4);
    ctx.save();
    ctx.translate(mast.x, cy);
    ctx.rotate(-0.4 + Math.sin(this.ambient * 0.5) * 0.15);
    // Radar pulse rings.
    for (let i = 0; i < 2; i++) {
      const ph = (this.ambient * 0.42 + i * 0.5) % 1;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 20 + ph * 20, 9 + ph * 9, 0, -0.9, 0.9);
      ctx.strokeStyle = pal.primary;
      ctx.globalAlpha = (1 - ph) * 0.35;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Dish.
    const dg = ctx.createLinearGradient(-24, -11, 24, 11);
    dg.addColorStop(0, pal.hullTrim);
    dg.addColorStop(1, pal.hullRight);
    ctx.beginPath();
    ctx.ellipse(0, 0, 25, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = dg;
    ctx.fill();
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 18.5, 7.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.dark;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-3, -1.5, 9, 3.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.primary + '55';
    ctx.fill();
    // Feed horn.
    line(ctx, { x: 0, y: 0 }, { x: 13, y: -12 }, pal.hullTrim, 2);
    line(ctx, { x: 13, y: -12 }, { x: 2, y: 1 }, pal.hullTrim, 1.4);
    circle(ctx, 13, -12, 3, pal.glow);
    ctx.restore();
    this.led(ctx, mast.x + 22, pt(0.0, 0.06, 11).y, pal.warm, 0.2, 1.8);
    this.led(ctx, pt(0.66, 0.74).x, pt(0.66, 0.74).y - 7, pal.primary, 1.4, 1.8);
  }

  // ---------- Sentinel Turret ----------

  private turret(ctx: CanvasRenderingContext2D, pal: Palette, angle: number): void {
    this.pad(ctx, pal, 0.94, 0.94);
    // Armored base.
    this.prism(ctx, 0, 0.02, 0.82, 0.82, 8, pal, 0);
    this.facePanel(ctx, 0, 0.02, 0.82, 0.82, 'right', 4.6, 6.8, 0.14, 0.86, pal.primary);
    this.facePanel(ctx, 0, 0.02, 0.82, 0.82, 'left', 2.4, 5.6, 0.3, 0.7, pal.dark);
    this.topPanel(ctx, 0, 0.02, 0.58, 0.58, 8, pal.hullTrim + '88');
    // Rotating head.
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const screenAngle = Math.atan2((ca + sa) * HH, (ca - sa) * HW);
    ctx.save();
    ctx.translate(0, -9);
    ctx.rotate(screenAngle);
    ctx.scale(1, 0.62);
    // Barrel mount.
    ctx.fillStyle = pal.hullTrim;
    ctx.fillRect(8, -3, 23, 3);
    ctx.fillRect(8, 1, 23, 3);
    ctx.fillStyle = pal.hullDark;
    ctx.fillRect(29, -4, 4, 4.6);
    ctx.fillRect(29, 1.4, 4, 4.6);
    ctx.fillStyle = pal.primary + 'bb';
    ctx.fillRect(19, -3, 3, 3);
    ctx.fillRect(19, 1, 3, 3);
    // Head body.
    ctx.beginPath();
    ctx.moveTo(-12, -9);
    ctx.lineTo(6, -10);
    ctx.lineTo(13, -5);
    ctx.lineTo(13, 5);
    ctx.lineTo(6, 10);
    ctx.lineTo(-12, 9);
    ctx.lineTo(-15, 0);
    ctx.closePath();
    const hg = ctx.createLinearGradient(-12, -9, 12, 9);
    hg.addColorStop(0, pal.hullTop);
    hg.addColorStop(1, pal.hullRight);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,225,235,0.3)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = pal.primary;
    ctx.fillRect(-8, -2.4, 11, 4.8);
    ctx.fillStyle = pal.hullDark;
    ctx.beginPath();
    ctx.arc(-5, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.glow;
    ctx.fillRect(4, -1.2, 4, 2.4);
    ctx.restore();
    this.led(ctx, 19, -4, pal.primary, 0.5, 1.4);
  }
}
