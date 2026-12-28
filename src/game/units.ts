// Unit sprites: compact vector infantry and vehicles in isometric projection.

import { COLORS, UNITS, type UnitDef } from './data';
import { tileToIso } from './map';
import type { Unit } from './engine';
import type { Palette } from './structures';

const HW = 36;
const HH = 18;

function screenAngle(tileAngle: number): number {
  const c = Math.cos(tileAngle);
  const s = Math.sin(tileAngle);
  return Math.atan2((c + s) * HH, (c - s) * HW);
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function cog(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export class UnitPainter {
  ambient = 0;

  draw(ctx: CanvasRenderingContext2D, u: Unit): void {
    const iso = tileToIso(u.x, u.y);
    const def = UNITS[u.type];
    const pal = COLORS[u.team] as Palette;
    if (def.category === 'infantry') this.infantry(ctx, u, def, pal, iso.x, iso.y);
    else this.vehicle(ctx, u, def, pal, iso.x, iso.y);
  }

  // ---------- Infantry ----------

  private infantry(ctx: CanvasRenderingContext2D, u: Unit, def: UnitDef, pal: Palette, sx: number, sy: number): void {
    ctx.save();
    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(sx + 3, sy + 1.5, 10.5, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();

    const phase = this.ambient * (u.walking ? 11 : 2.2) + u.id * 1.7;
    const bob = u.walking ? Math.abs(Math.sin(phase)) * -1.8 : Math.sin(phase) * 0.45;
    const swing = u.walking ? Math.sin(phase) * 3 : 0;

    ctx.translate(sx, sy + bob);
    ctx.scale(u.flip, 1);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Legs and boots.
    for (const side of [-1, 1]) {
      const lx = side === -1 ? -4.2 : 0.8;
      const off = side === -1 ? swing : -swing;
      rr(ctx, lx + off * 0.55, -10, 3.4, 8.2, 1.2, '#152329');
      rr(ctx, lx + off * 0.55 - 0.4, -2.8, 4.6, 3, 1, '#0c1519');
    }

    // Backpack / power pack.
    const heavy = u.type !== 'rifleman';
    rr(ctx, -8.6, -21, heavy ? 5.4 : 4.2, heavy ? 11 : 8.5, 1.6, pal.dark);
    if (u.type === 'rocketeer') {
      ctx.fillStyle = pal.warm;
      ctx.fillRect(-7.8, -22.4, 1.6, 3.2);
      ctx.fillRect(-5.4, -22.4, 1.6, 3.2);
    } else if (u.type === 'grenadier') {
      cog(ctx, -6.6, -16.5, 2.2, pal.warm);
    } else {
      ctx.fillStyle = pal.primary;
      ctx.fillRect(-7.4, -19.5, 1.4, 5);
    }

    // Torso.
    ctx.beginPath();
    ctx.moveTo(-6.2, -20.6);
    ctx.lineTo(3.8, -20.8);
    ctx.lineTo(7, -14.2);
    ctx.lineTo(5.2, -8.8);
    ctx.lineTo(-5.2, -8.6);
    ctx.lineTo(-7.2, -13.8);
    ctx.closePath();
    const tg = ctx.createLinearGradient(-6, -20, 6, -9);
    tg.addColorStop(0, pal.primary);
    tg.addColorStop(0.45, pal.secondary);
    tg.addColorStop(1, pal.dark);
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(5,12,15,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Chest plate and belt.
    rr(ctx, -2.4, -18.6, 7.4, 7.4, 1.8, heavy ? pal.hullRight : pal.hullTop);
    ctx.fillStyle = pal.hullLeft;
    ctx.fillRect(-5, -10.4, 9.6, 1.8);
    ctx.fillStyle = pal.primary;
    ctx.fillRect(0.4, -17.2, 2.2, 4.2);

    // Shoulder pads.
    cog(ctx, -5.2, -17.2, 3.1, heavy ? pal.hullTrim : pal.secondary);
    cog(ctx, 4.4, -17.4, 3.3, heavy ? pal.hullTrim : pal.secondary);
    cog(ctx, -5.6, -17.8, 1.2, pal.primary);

    // Head / helmet.
    ctx.fillStyle = '#1a272d';
    ctx.fillRect(-0.8, -22.4, 4.4, 3.2);
    cog(ctx, 1.3, -24.6, 4.5, pal.hullTrim);
    ctx.beginPath();
    ctx.arc(1.3, -24.6, 4.5, Math.PI * 1.05, Math.PI * 1.9);
    ctx.strokeStyle = 'rgba(210,238,244,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Visor.
    rr(ctx, 2.2, -26.2, 3.6, 2.4, 1.1, pal.primary);
    ctx.fillStyle = pal.glow;
    ctx.fillRect(4.4, -25.8, 1.2, 1.5);
    // Team stripe on helmet.
    ctx.fillStyle = u.team === 'player' ? pal.primary : pal.warm;
    ctx.fillRect(-2.4, -28.2, 5, 1.3);

    // Weapon.
    const recoil = u.recoil * 2.2;
    if (u.type === 'rifleman') {
      ctx.strokeStyle = pal.hullTrim;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(3.6, -16); ctx.lineTo(8.5, -13.8); ctx.stroke();
      ctx.strokeStyle = '#162228';
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(2 + -recoil, -14.4); ctx.lineTo(19 - recoil, -14.6); ctx.stroke();
      ctx.strokeStyle = '#7d949e';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(7 - recoil, -15.4); ctx.lineTo(20 - recoil, -15.6); ctx.stroke();
      ctx.fillStyle = pal.warm;
      ctx.fillRect(10 - recoil, -13.4, 2, 3.2);
    } else if (u.type === 'rocketeer') {
      ctx.strokeStyle = pal.hullTrim;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(4, -16.5); ctx.lineTo(10, -18.5); ctx.stroke();
      rr(ctx, -5.5 - recoil, -24.4, 24, 6.2, 2.8, '#26363e');
      rr(ctx, -5.5 - recoil, -24.4, 24, 2.6, 1.6, '#4e6670');
      ctx.fillStyle = pal.primary;
      ctx.fillRect(2 - recoil, -24, 4, 5.6);
      ctx.fillStyle = pal.hullDark;
      ctx.fillRect(16 - recoil, -25, 3, 7.4);
      ctx.fillStyle = pal.warm;
      ctx.beginPath();
      ctx.moveTo(19 - recoil, -24.6);
      ctx.lineTo(24.5 - recoil, -21.3);
      ctx.lineTo(19 - recoil, -18.2);
      ctx.closePath();
      ctx.fill();
    } else {
      // Grenadier with drum launcher.
      ctx.strokeStyle = pal.hullTrim;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(4, -16.4); ctx.lineTo(9.5, -14.6); ctx.stroke();
      rr(ctx, 1 - recoil, -17.6, 12.5, 5.4, 2.4, '#26363e');
      rr(ctx, 2 - recoil, -18.2, 10, 2.2, 1.2, '#526b75');
      cog(ctx, 7 - recoil, -13.4, 3.4, pal.hullTrim);
      cog(ctx, 7 - recoil, -13.4, 1.9, pal.warm);
      ctx.fillStyle = '#121c21';
      ctx.fillRect(13 - recoil, -17, 3, 4.4);
    }

    if (u.hitFlash > 0.55) {
      cog(ctx, 0, -16, 12, 'rgba(255,255,255,0.22)');
    }
    ctx.restore();
  }

  // ---------- Vehicles ----------

  private vehicle(ctx: CanvasRenderingContext2D, u: Unit, def: UnitDef, pal: Palette, sx: number, sy: number): void {
    const shadowR = u.type === 'buggy' ? 19 : u.type === 'harvester' ? 26 : 25;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(sx + 4.5, sy + 3.5, shadowR * 1.15, shadowR * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const sAng = screenAngle(u.facing);
    // Dust / tread baseline.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(sAng);
    ctx.scale(1, 0.62);
    ctx.lineJoin = 'round';
    switch (u.type) {
      case 'buggy': this.buggy(ctx, pal); break;
      case 'titan': this.titanBody(ctx, pal); break;
      case 'juggernaut': this.juggernautBody(ctx, pal); break;
      case 'harvester': this.harvester(ctx, u, def, pal); break;
      default: this.titanBody(ctx, pal);
    }
    ctx.restore();

    // Turret layer.
    ctx.save();
    ctx.translate(sx, sy - (u.type === 'juggernaut' ? 11 : 9));
    ctx.rotate(screenAngle(u.turretFacing));
    ctx.scale(1, 0.62);
    if (u.type === 'titan') this.titanTurret(ctx, u, pal);
    else if (u.type === 'juggernaut') this.juggernautTurret(ctx, u, pal);
    ctx.restore();

    if (u.hitFlash > 0.55) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,220,180,0.22)';
      ctx.beginPath();
      ctx.ellipse(sx, sy - 8, 20, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private wheels(ctx: CanvasRenderingContext2D, xs: number[], y: number, w: number, h: number): void {
    for (const x of xs) {
      for (const s of [-1, 1]) {
        rr(ctx, x - w / 2, s * y - h / 2, w, h, 1.8, '#0c1418');
        ctx.fillStyle = 'rgba(120,140,148,0.22)';
        ctx.fillRect(x - w / 2 + 1.2, s * y - 0.6, w - 2.4, 1.2);
      }
    }
  }

  private tracks(ctx: CanvasRenderingContext2D, halfLen: number, yIn: number, yOut: number, pal: Palette): void {
    for (const s of [-1, 1]) {
      rr(ctx, -halfLen, s * yIn, halfLen * 2, s * yOut - s * yIn, 3.2, '#0d1519');
      // Tread segments.
      ctx.fillStyle = pal.hullTrim + '66';
      for (let x = -halfLen + 3; x < halfLen - 1; x += 4.2) {
        ctx.fillRect(x, s * yIn + 1.2, 2, Math.abs(s * yOut - s * yIn) - 2.4);
      }
      ctx.strokeStyle = 'rgba(140,170,180,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-halfLen + 0.5, Math.min(s * yIn, s * yOut) + 0.5, halfLen * 2 - 1, Math.abs(s * yOut - s * yIn) - 1);
    }
  }

  private buggy(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.wheels(ctx, [-12, 11], 10.5, 8, 4.6);
    // Chassis.
    ctx.beginPath();
    ctx.moveTo(-17, -6);
    ctx.lineTo(-9, -8.6);
    ctx.lineTo(8, -8.2);
    ctx.lineTo(19, -3.4);
    ctx.lineTo(20, 3.2);
    ctx.lineTo(8, 8.4);
    ctx.lineTo(-9, 8.8);
    ctx.lineTo(-17, 6.6);
    ctx.closePath();
    const g = ctx.createLinearGradient(-16, -8, 16, 8);
    g.addColorStop(0, pal.primary);
    g.addColorStop(0.45, pal.secondary);
    g.addColorStop(1, pal.dark);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,14,18,0.6)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Team stripe.
    ctx.fillStyle = pal.primary;
    ctx.fillRect(-12, -1.8, 16, 3.6);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(-12, -1.8, 16, 1.2);
    // Cockpit glass.
    ctx.beginPath();
    ctx.moveTo(3, -6.2);
    ctx.lineTo(11, -5.2);
    ctx.lineTo(14, -2.4);
    ctx.lineTo(14, 2.4);
    ctx.lineTo(11, 5.2);
    ctx.lineTo(3, 6);
    ctx.closePath();
    ctx.fillStyle = '#0a1a22';
    ctx.fill();
    ctx.strokeStyle = pal.glow + '88';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, -4.4);
    ctx.lineTo(11, -3.6);
    ctx.strokeStyle = 'rgba(160,236,255,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Front bumper + lights.
    rr(ctx, 17.4, -5, 2.8, 10, 1, '#152227');
    cog(ctx, 19.4, -3.2, 1.2, pal.warm);
    cog(ctx, 19.4, 3.2, 1.2, pal.warm);
    // Rear spoiler.
    rr(ctx, -19, -9, 3.2, 18, 1.2, '#111c21');
    ctx.fillStyle = pal.primary;
    ctx.fillRect(-19, -9, 3.2, 2.2);
    ctx.fillRect(-19, 6.8, 3.2, 2.2);
    // Roof rack.
    rr(ctx, -8, -5.6, 7, 11.2, 1.4, 'rgba(10,18,22,0.55)');
  }

  private titanBody(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.tracks(ctx, 21, 10.2, 16.6, pal);
    // Hull.
    ctx.beginPath();
    ctx.moveTo(-21, -9.4);
    ctx.lineTo(-11, -12.2);
    ctx.lineTo(13, -11.2);
    ctx.lineTo(23, -6.4);
    ctx.lineTo(24, 0);
    ctx.lineTo(23, 6.4);
    ctx.lineTo(13, 11.2);
    ctx.lineTo(-11, 12.2);
    ctx.lineTo(-21, 9.4);
    ctx.lineTo(-23, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(-20, -12, 20, 12);
    g.addColorStop(0, pal.hullTop);
    g.addColorStop(0.55, pal.hullRight);
    g.addColorStop(1, pal.hullLeft);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,225,235,0.24)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Front glacis lights.
    cog(ctx, 21, -4.6, 1.4, pal.warm);
    cog(ctx, 21, 4.6, 1.4, pal.warm);
    // Team accent side skirts.
    ctx.fillStyle = pal.primary;
    ctx.fillRect(-13, -12.4, 22, 2.3);
    ctx.fillRect(-13, 10.1, 22, 2.3);
    // Engine deck.
    ctx.fillStyle = 'rgba(7,14,18,0.65)';
    ctx.fillRect(-20, -6.4, 9, 12.8);
    ctx.fillStyle = pal.hullTrim + 'aa';
    for (let i = 0; i < 4; i++) ctx.fillRect(-18.5, -4.8 + i * 2.7, 6, 1.2);
    // Armor plate lines.
    ctx.strokeStyle = 'rgba(8,16,20,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9, -10.5); ctx.lineTo(-9, 10.5);
    ctx.moveTo(9, -9.6); ctx.lineTo(9, 9.6);
    ctx.stroke();
    // Depleted / accent chevron on nose.
    ctx.fillStyle = pal.primary + 'ee';
    ctx.beginPath();
    ctx.moveTo(14, -4.6); ctx.lineTo(19, 0); ctx.lineTo(14, 4.6); ctx.lineTo(15.2, 0);
    ctx.closePath();
    ctx.fill();
  }

  private titanTurret(ctx: CanvasRenderingContext2D, u: Unit, pal: Palette): void {
    // Barrel.
    const rec = u.recoil * 5;
    rr(ctx, 8 - rec, -2.5, 29, 5, 1.6, pal.hullTrim);
    rr(ctx, 34 - rec, -3.6, 5, 7.2, 1.4, pal.hullDark);
    ctx.fillStyle = 'rgba(200,232,240,0.35)';
    ctx.fillRect(10 - rec, -2.2, 22, 1.2);
    ctx.fillStyle = pal.primary;
    ctx.fillRect(18 - rec, -2.5, 4, 5);
    // Turret body.
    ctx.beginPath();
    ctx.moveTo(-12, -9);
    ctx.lineTo(4, -10);
    ctx.lineTo(12, -6);
    ctx.lineTo(14, 0);
    ctx.lineTo(12, 6);
    ctx.lineTo(4, 10);
    ctx.lineTo(-12, 9);
    ctx.lineTo(-15, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(-12, -9, 12, 9);
    g.addColorStop(0, pal.hullTrim);
    g.addColorStop(0.5, pal.hullTop);
    g.addColorStop(1, pal.hullRight);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,232,240,0.3)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Accent stripe and hatch.
    ctx.fillStyle = pal.primary;
    ctx.fillRect(-8, -2.1, 12, 4.2);
    cog(ctx, -6, 0, 3.4, pal.hullDark);
    cog(ctx, -6, 0, 1.6, pal.glow);
    ctx.fillStyle = 'rgba(8,16,20,0.5)';
    ctx.fillRect(-11, -6.8, 3.2, 13.6);
  }

  private juggernautBody(ctx: CanvasRenderingContext2D, pal: Palette): void {
    this.tracks(ctx, 24, 11, 18.4, pal);
    // Rear stabilizer pads.
    rr(ctx, -29, -17.5, 8, 5.4, 1.6, pal.hullDark);
    rr(ctx, -29, 12.1, 8, 5.4, 1.6, pal.hullDark);
    ctx.beginPath();
    ctx.moveTo(-24, -10.2);
    ctx.lineTo(-12, -13.2);
    ctx.lineTo(14, -12);
    ctx.lineTo(25, -6.8);
    ctx.lineTo(26, 6.8);
    ctx.lineTo(14, 12);
    ctx.lineTo(-12, 13.2);
    ctx.lineTo(-24, 10.2);
    ctx.closePath();
    const g = ctx.createLinearGradient(-22, -13, 22, 13);
    g.addColorStop(0, pal.hullTop);
    g.addColorStop(0.6, pal.hullRight);
    g.addColorStop(1, pal.hullLeft);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,225,235,0.24)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = pal.primary;
    ctx.fillRect(-15, -13.4, 26, 2.3);
    ctx.fillRect(-15, 11.1, 26, 2.3);
    // Hazard stripes near the rear.
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? pal.warm : '#11191d';
      ctx.fillRect(-21 + i * 2.6, -9.4, 2.1, 18.8);
    }
    // Engine deck grilles.
    ctx.fillStyle = 'rgba(7,14,18,0.6)';
    ctx.fillRect(-14, -7, 10, 14);
    ctx.fillStyle = pal.hullTrim + 'aa';
    for (let i = 0; i < 4; i++) ctx.fillRect(-12.5, -5.4 + i * 2.9, 7, 1.3);
    cog(ctx, 22, -4.4, 1.3, pal.warm);
    cog(ctx, 22, 4.4, 1.3, pal.warm);
  }

  private juggernautTurret(ctx: CanvasRenderingContext2D, u: Unit, pal: Palette): void {
    const rec = u.recoil * 7;
    rr(ctx, 6 - rec, -3, 46, 6, 2, pal.hullTrim);
    rr(ctx, 14 - rec, -3.9, 26, 7.8, 2.2, pal.hullRight);
    rr(ctx, 48 - rec, -4.8, 6.5, 9.6, 1.8, pal.hullDark);
    ctx.fillStyle = 'rgba(205,236,244,0.3)';
    ctx.fillRect(8 - rec, -2.6, 34, 1.4);
    ctx.fillStyle = pal.primary;
    ctx.fillRect(22 - rec, -3.9, 5, 7.8);
    ctx.fillStyle = pal.warm;
    ctx.fillRect(41 - rec, -3.9, 2, 7.8);
    // Turret housing.
    ctx.beginPath();
    ctx.moveTo(-15, -10);
    ctx.lineTo(4, -11.4);
    ctx.lineTo(13, -7);
    ctx.lineTo(15, 0);
    ctx.lineTo(13, 7);
    ctx.lineTo(4, 11.4);
    ctx.lineTo(-15, 10);
    ctx.lineTo(-18, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(-14, -11, 14, 11);
    g.addColorStop(0, pal.hullTrim);
    g.addColorStop(0.55, pal.hullTop);
    g.addColorStop(1, pal.hullRight);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,232,240,0.3)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = pal.primary;
    ctx.fillRect(-10, -2.6, 15, 5.2);
    cog(ctx, -7, 0, 4, pal.hullDark);
    cog(ctx, -7, 0, 2, pal.warm);
    // Loading arm.
    ctx.fillStyle = pal.hullTrim;
    ctx.fillRect(2, -13.6, 3.4, 26);
  }

  private harvester(ctx: CanvasRenderingContext2D, u: Unit, def: UnitDef, pal: Palette): void {
    this.tracks(ctx, 23, 11.2, 18.8, pal);
    // Main chassis.
    ctx.beginPath();
    ctx.moveTo(-23, -10);
    ctx.lineTo(-8, -13);
    ctx.lineTo(14, -12.4);
    ctx.lineTo(25, -7.5);
    ctx.lineTo(27, 0);
    ctx.lineTo(25, 7.5);
    ctx.lineTo(14, 12.4);
    ctx.lineTo(-8, 13);
    ctx.lineTo(-23, 10);
    ctx.closePath();
    const g = ctx.createLinearGradient(-22, -13, 22, 13);
    g.addColorStop(0, pal.hullTop);
    g.addColorStop(0.55, pal.hullRight);
    g.addColorStop(1, pal.hullLeft);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,225,235,0.26)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Cab at the front.
    rr(ctx, 6, -9.4, 15, 18.8, 3, '#0e1c23');
    ctx.beginPath();
    ctx.moveTo(9, -7.2);
    ctx.lineTo(19, -6);
    ctx.lineTo(21, 0);
    ctx.lineTo(19, 6);
    ctx.lineTo(9, 7.2);
    ctx.closePath();
    ctx.fillStyle = '#0a1b24';
    ctx.fill();
    ctx.strokeStyle = pal.glow + '77';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(170,240,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(11, -5.4); ctx.lineTo(18, -4.6);
    ctx.moveTo(11, 5.4); ctx.lineTo(18, 4.6);
    ctx.stroke();
    ctx.fillStyle = pal.primary;
    ctx.fillRect(8.4, -1.6, 12, 3.2);
    cog(ctx, 23.2, -5, 1.5, pal.warm);
    cog(ctx, 23.2, 5, 1.5, pal.warm);
    // Front intake roller.
    rr(ctx, 24, -8.4, 6, 16.8, 2.4, '#142227');
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = pal.hullTrim + 'aa';
      ctx.fillRect(25 + i * 1.4, -7.4, 0.9, 14.8);
    }
    // Rear cargo hopper.
    rr(ctx, -22, -10.8, 27, 21.6, 3, pal.hullDark);
    ctx.strokeStyle = pal.hullTrim + '99';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const cap = def.cargo ?? 300;
    const ratio = Math.max(0, Math.min(1, u.cargo / cap));
    if (ratio > 0.02) {
      const pulse = 0.85 + 0.15 * Math.sin(this.ambient * 4);
      const w = 22.5 * ratio;
      const cg = ctx.createLinearGradient(-20, 0, -20 + w, 0);
      cg.addColorStop(0, pal.secondary);
      cg.addColorStop(1, pal.primary);
      ctx.globalAlpha = pulse;
      rr(ctx, -20.2, -8.4, w, 16.8, 2, cg);
      ctx.globalAlpha = 1;
      // Faceted crystal lumps.
      for (let i = 0; i < Math.ceil(ratio * 5); i++) {
        const cx = -18 + i * 4.2;
        ctx.beginPath();
        ctx.moveTo(cx, -5.6); ctx.lineTo(cx + 3.2, -1.4); ctx.lineTo(cx, 2.8); ctx.lineTo(cx - 2.4, -1.4);
        ctx.closePath();
        ctx.fillStyle = 'rgba(225,252,255,0.5)';
        ctx.fill();
      }
      cog(ctx, -20 + w - 3, 0, 2.4, pal.glow);
    } else {
      // Empty hopper ribs.
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-19, -7.4, 19, 14.8);
      ctx.fillStyle = pal.hullTrim + '66';
      for (let i = 0; i < 3; i++) ctx.fillRect(-17 + i * 6, -7.4, 1.2, 14.8);
    }
    // Hazard band on the side.
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? pal.warm : '#101a1e';
      ctx.fillRect(-19 + i * 3.2, -12.2, 2.6, 2.2);
      ctx.fillRect(-19 + i * 3.2, 10, 2.6, 2.2);
    }
  }
}
