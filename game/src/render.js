// Lantern Skies — software 3D renderer: terrain, river, village, rings, aircraft, cockpit and HUD.
// Plain canvas polygons with painter sorting and distance fog; no library, no network.
import { RUNWAY, terrainHeight, riverX, hash2, clamp, lerp, wrapAngle } from './world.js';

export function basis(heading, pitch, roll) {
  const fwd = { x: Math.sin(heading) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(heading) * Math.cos(pitch) };
  const r0 = { x: Math.cos(heading), y: 0, z: Math.sin(heading) };
  const u0 = { x: -Math.sin(heading) * Math.sin(pitch), y: Math.cos(pitch), z: Math.cos(heading) * Math.sin(pitch) };
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const right = { x: r0.x * cr + u0.x * sr, y: r0.y * cr + u0.y * sr, z: r0.z * cr + u0.z * sr };
  const up = { x: u0.x * cr - r0.x * sr, y: u0.y * cr - r0.y * sr, z: u0.z * cr - r0.z * sr };
  return { fwd, right, up };
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
}
function shade(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return `rgb(${clamp(Math.round(r * f), 0, 255)},${clamp(Math.round(g * f), 0, 255)},${clamp(Math.round(b * f), 0, 255)})`;
}

export class Renderer {
  constructor(ctx) { this.ctx = ctx; this.W = 1280; this.H = 720; }
  resize(w, h) { this.W = w; this.H = h; this.focal = h * 1.05; }

  setCamera(pos, heading, pitch, roll) {
    this.cam = pos; this.b = basis(heading, pitch, roll);
    this.camHeading = heading;
  }
  project(p) {
    const dx = p.x - this.cam.x, dy = p.y - this.cam.y, dz = p.z - this.cam.z;
    const b = this.b;
    const cx = dx * b.right.x + dy * b.right.y + dz * b.right.z;
    const cy = dx * b.up.x + dy * b.up.y + dz * b.up.z;
    const cz = dx * b.fwd.x + dy * b.fwd.y + dz * b.fwd.z;
    if (cz < 1.5) return null;
    return { x: this.W / 2 + (cx / cz) * this.focal, y: this.H / 2 - (cy / cz) * this.focal, z: cz, s: this.focal / cz };
  }
  poly(points, fill, stroke) {
    const pts = points.map((p) => this.project(p));
    if (pts.some((p) => !p)) return false;
    const c = this.ctx;
    c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
    return true;
  }
  line(a, b, color, width) {
    const pa = this.project(a), pb = this.project(b);
    if (!pa || !pb) return;
    const c = this.ctx;
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round';
    c.beginPath(); c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); c.stroke();
  }

  drawSky(course, heading, pitch, time) {
    const c = this.ctx, W = this.W, H = this.H;
    const horizon = H / 2 + Math.tan(-pitch) * this.focal * 0.55;
    const g = c.createLinearGradient(0, 0, 0, Math.max(H, horizon + H * 0.4));
    g.addColorStop(0, course.sky[0]); g.addColorStop(0.45, course.sky[1]);
    g.addColorStop(0.72, course.sky[2]); g.addColorStop(1, course.sky[3]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // Stars fade in on the night course.
    if (course.night > 0.4) {
      c.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 130; i++) {
        const sx = (hash2(i, 31, course.seed) * W * 1.6 - heading * 220) % (W + 40);
        const sy = hash2(i, 37, course.seed) * H * 0.5;
        const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
        c.globalAlpha = (0.35 + 0.6 * tw) * course.night;
        c.fillRect((sx + W + 40) % (W + 40) - 20, sy, 2, 2);
      }
      c.globalAlpha = 1;
    }
    // Sun / moon with a soft halo, placed by bearing so it tracks as you turn.
    const sunBearing = course.night > 0.4 ? 2.4 : -0.7;
    const rel = wrapAngle(sunBearing - heading);
    if (Math.abs(rel) < 1.5) {
      const sx = W / 2 + Math.tan(rel) * this.focal;
      const sy = horizon - H * (course.night > 0.4 ? 0.34 : 0.2);
      const halo = c.createRadialGradient(sx, sy, 4, sx, sy, H * 0.34);
      halo.addColorStop(0, course.sun); halo.addColorStop(0.18, course.sky[3] + 'aa'); halo.addColorStop(1, 'transparent');
      c.fillStyle = halo; c.fillRect(sx - H * 0.34, sy - H * 0.34, H * 0.68, H * 0.68);
      c.fillStyle = course.sun; c.beginPath(); c.arc(sx, sy, course.night > 0.4 ? 26 : 34, 0, 7); c.fill();
      if (course.night > 0.4) { c.fillStyle = course.sky[1]; c.beginPath(); c.arc(sx + 12, sy - 6, 22, 0, 7); c.fill(); }
    }
    // Distant ridge silhouette, parallax against heading.
    c.fillStyle = mix(course.sky[1], course.rock, 0.45);
    c.globalAlpha = 0.55;
    c.beginPath(); c.moveTo(0, horizon + 4);
    for (let x = 0; x <= W; x += 32) {
      const a = heading + (x - W / 2) / this.focal;
      const hgt = 46 + 60 * Math.abs(Math.sin(a * 3.1 + course.seed)) + 34 * Math.sin(a * 7.3);
      c.lineTo(x, horizon - hgt + pitch * 160);
    }
    c.lineTo(W, horizon + 4); c.closePath(); c.fill();
    c.globalAlpha = 1;
    return horizon;
  }

  drawTerrain(state) {
    const { course, plane } = state;
    const step = 135, range = 16;
    const cx = Math.round(plane.x / step) * step, cz = Math.round(plane.z / step) * step;
    const cells = [];
    for (let i = -range; i < range; i++) for (let j = -range; j < range; j++) {
      const x = cx + i * step, z = cz + j * step;
      const d = Math.hypot(x + step / 2 - plane.x, z + step / 2 - plane.z);
      if (d > step * range * 1.02) continue;
      cells.push({ x, z, d });
    }
    cells.sort((a, b) => b.d - a.d);
    for (const cell of cells) {
      const { x, z } = cell;
      const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]]
        .map(([px, pz]) => ({ x: px, y: terrainHeight(px, pz, course), z: pz }));
      const avg = corners.reduce((s, p) => s + p.y, 0) / 4;
      const slope = Math.max(...corners.map((p) => p.y)) - Math.min(...corners.map((p) => p.y));
      let col;
      const riverD = Math.abs(x + step / 2 - riverX(z + step / 2));
      if (avg < 17 && riverD < 150) col = course.water;
      else if (avg > 640) col = course.snow;
      else if (slope > 135 || avg > 505) col = course.rock;
      else {
        const band = Math.min(3, Math.floor(avg / 125 + hash2(x / step, z / step, course.seed) * 0.9));
        col = course.grass[band];
      }
      const fogT = clamp((cell.d - 700) / 2600, 0, 0.82);
      this.poly(corners, mix(col, course.fog, fogT));
    }
  }

  drawRunway(state) {
    const { course, plane } = state, c = this.ctx;
    const y = RUNWAY.elev + 1.2, hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
    const x = RUNWAY.x, z = RUNWAY.z;
    // Apron and strip.
    this.poly([{ x: x - hw - 26, y: y - 0.6, z: z - hl - 30 }, { x: x + hw + 26, y: y - 0.6, z: z - hl - 30 },
      { x: x + hw + 26, y: y - 0.6, z: z + hl + 30 }, { x: x - hw - 26, y: y - 0.6, z: z + hl + 30 }], mix('#6a7a5c', course.fog, 0.25));
    this.poly([{ x: x - hw, y, z: z - hl }, { x: x + hw, y, z: z - hl }, { x: x + hw, y, z: z + hl }, { x: x - hw, y, z: z + hl }],
      mix('#3c4148', course.fog, clamp(Math.hypot(plane.x - x, plane.z - z) / 4200, 0, 0.6)));
    // Edge lines, centre dashes and threshold bars.
    for (const s of [-1, 1]) this.line({ x: x + s * (hw - 2), y: y + 0.4, z: z - hl }, { x: x + s * (hw - 2), y: y + 0.4, z: z + hl }, '#e8e4d8', 2);
    for (let dz = -hl + 40; dz < hl - 30; dz += 64)
      this.poly([{ x: x - 1.6, y: y + 0.4, z: z + dz }, { x: x + 1.6, y: y + 0.4, z: z + dz },
        { x: x + 1.6, y: y + 0.4, z: z + dz + 34 }, { x: x - 1.6, y: y + 0.4, z: z + dz + 34 }], '#f2ecd8');
    for (const end of [-1, 1]) for (let i = -3; i <= 3; i++)
      this.poly([{ x: x + i * 6 - 1.8, y: y + 0.4, z: z + end * (hl - 26) }, { x: x + i * 6 + 1.8, y: y + 0.4, z: z + end * (hl - 26) },
        { x: x + i * 6 + 1.8, y: y + 0.4, z: z + end * (hl - 58) }, { x: x + i * 6 - 1.8, y: y + 0.4, z: z + end * (hl - 58) }], '#f2ecd8');
    // Edge lanterns, lit at dusk and night.
    for (let dz = -hl; dz <= hl; dz += 95) for (const s of [-1, 1]) {
      const p = this.project({ x: x + s * (hw + 7), y: y + 3, z: z + dz });
      if (!p) continue;
      const r = clamp(2.6 * p.s, 1.2, 7);
      c.fillStyle = course.accent; c.shadowColor = course.accent; c.shadowBlur = 12 * course.night + 4;
      c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); c.shadowBlur = 0;
    }
    // Tower and hangar beside the strip.
    this.drawBox(x + 120, RUNWAY.elev, z + 180, 26, 54, 26, '#d8cfba', '#8a4a3c', 0.2, course);
    this.drawBox(x + 150, RUNWAY.elev, z - 60, 86, 30, 60, '#b9c2c9', '#5c6a72', 0, course);
    this.drawBox(x - 140, RUNWAY.elev, z + 40, 64, 24, 48, '#cbbfa4', '#7a5a44', 0, course);
  }

  drawBox(x, groundY, z, w, h, d, wall, roof, rot, course) {
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const pt = (lx, ly, lz) => ({ x: x + lx * cos - lz * sin, y: groundY + ly, z: z + lx * sin + lz * cos });
    const fogT = clamp(Math.hypot(x - this.cam.x, z - this.cam.z) / 3800, 0, 0.7);
    const faces = [
      { pts: [pt(-w / 2, 0, -d / 2), pt(w / 2, 0, -d / 2), pt(w / 2, h, -d / 2), pt(-w / 2, h, -d / 2)], col: shade(wall, 0.82) },
      { pts: [pt(w / 2, 0, -d / 2), pt(w / 2, 0, d / 2), pt(w / 2, h, d / 2), pt(w / 2, h, -d / 2)], col: shade(wall, 0.66) },
      { pts: [pt(-w / 2, 0, d / 2), pt(-w / 2, 0, -d / 2), pt(-w / 2, h, -d / 2), pt(-w / 2, h, d / 2)], col: shade(wall, 0.94) },
      { pts: [pt(w / 2, 0, d / 2), pt(-w / 2, 0, d / 2), pt(-w / 2, h, d / 2), pt(w / 2, h, d / 2)], col: shade(wall, 0.74) },
    ];
    faces.sort((a, b) => this.dist(b.pts[0]) - this.dist(a.pts[0]));
    for (const f of faces) this.poly(f.pts, mix(f.col.startsWith('#') ? f.col : wall, course.fog, fogT * 0.6));
    // Pitched roof.
    const ridge = h + Math.min(w, d) * 0.42;
    this.poly([pt(-w / 2 - 2, h, -d / 2 - 2), pt(w / 2 + 2, h, -d / 2 - 2), pt(w / 2 + 2, h, d / 2 + 2), pt(-w / 2 - 2, h, d / 2 + 2)], mix(roof, course.fog, fogT * 0.6));
    this.poly([pt(-w / 2 - 2, h, -d / 2 - 2), pt(0, ridge, -d / 2 - 2), pt(0, ridge, d / 2 + 2), pt(-w / 2 - 2, h, d / 2 + 2)], mix(shade(roof, 1.12).startsWith('rgb') ? roof : roof, course.fog, fogT * 0.5));
    this.poly([pt(w / 2 + 2, h, -d / 2 - 2), pt(w / 2 + 2, h, d / 2 + 2), pt(0, ridge, d / 2 + 2), pt(0, ridge, -d / 2 - 2)], mix(roof, course.fog, fogT * 0.65));
    // Lit windows at dusk/night.
    if (course.night > 0.1) {
      const c = this.ctx; c.fillStyle = '#ffd98a';
      for (let i = 0; i < 3; i++) {
        const p = this.project(pt(-w / 4 + i * w / 4, h * 0.55, -d / 2 - 0.5));
        if (p) c.fillRect(p.x - 2, p.y - 2, clamp(0.5 * p.s, 1, 5), clamp(0.7 * p.s, 1, 6));
      }
    }
  }
  dist(p) { return Math.hypot(p.x - this.cam.x, p.y - this.cam.y, p.z - this.cam.z); }

  drawObjects(state) {
    const { course, built, plane, time } = state;
    const items = [];
    const add = (x, y, z, fn) => { const d = Math.hypot(x - plane.x, y - plane.y, z - plane.z); if (d < 3400) items.push({ d, fn }); };
    // Pine forest on a hashed grid, kept off the river, runway and village.
    const step = 175, cx = Math.round(plane.x / step), cz = Math.round(plane.z / step);
    for (let i = -11; i <= 11; i++) for (let j = -11; j <= 11; j++) {
      const gx = cx + i, gz = cz + j;
      const r = hash2(gx, gz, course.seed + 51);
      if (r > 0.42) continue;
      const x = gx * step + (hash2(gx, gz, 3) - 0.5) * 110;
      const z = gz * step + (hash2(gx, gz, 5) - 0.5) * 110;
      if (Math.abs(x - riverX(z)) < 130) continue;
      if (Math.abs(x - RUNWAY.x) < 210 && Math.abs(z - RUNWAY.z) < 620) continue;
      const y = terrainHeight(x, z, course);
      if (y > 520 || y < 20) continue;
      const s = 0.8 + hash2(gx, gz, 7) * 0.9;
      add(x, y, z, () => this.drawTree(x, y, z, s, course));
    }
    for (const h of built.houses) {
      const y = terrainHeight(h.x, h.z, course);
      add(h.x, y, h.z, () => this.drawBox(h.x, y - 2, h.z, h.w, h.h, h.d, course.wall, course.roof, h.rot, course));
    }
    for (const cloud of built.clouds) add(cloud.x, cloud.y, cloud.z, () => this.drawCloud(cloud, course));
    built.rings.forEach((ring, i) => add(ring.x, ring.y, ring.z, () => this.drawRing(ring, i, state)));
    for (const l of built.lanterns) if (!l.taken) add(l.x, l.y, l.z, () => this.drawLantern(l, state));
    items.sort((a, b) => b.d - a.d);
    for (const it of items) it.fn();
    // Birds: three small chevrons drifting over the valley.
    const c = this.ctx; c.strokeStyle = 'rgba(30,40,55,0.75)'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const bx = Math.sin(time * 0.05 + i * 1.7) * 700 + i * 90 - 200;
      const bz = -300 + Math.cos(time * 0.04 + i) * 500;
      const p = this.project({ x: bx, y: 520 + Math.sin(time + i * 2) * 14, z: bz });
      if (!p) continue;
      const w = clamp(1.6 * p.s, 3, 16), flap = Math.sin(time * 7 + i * 2.1) * w * 0.45;
      c.beginPath(); c.moveTo(p.x - w, p.y + flap); c.lineTo(p.x, p.y); c.lineTo(p.x + w, p.y + flap); c.stroke();
    }
  }

  drawTree(x, y, z, s, course) {
    const c = this.ctx;
    const base = this.project({ x, y, z }), top = this.project({ x, y: y + 34 * s, z });
    if (!base || !top) return;
    const h = base.y - top.y; if (h < 3) return;
    const w = h * 0.34;
    const fogT = clamp(base.z / 3000, 0, 0.75);
    c.fillStyle = mix('#5a4230', course.fog, fogT);
    c.fillRect(base.x - w * 0.07, base.y - h * 0.22, w * 0.14, h * 0.22);
    for (let tier = 0; tier < 3; tier++) {
      const ty = base.y - h * (0.16 + tier * 0.27), tw = w * (1 - tier * 0.26);
      c.fillStyle = mix(tier % 2 ? course.tree2 : course.tree, course.fog, fogT);
      c.beginPath(); c.moveTo(base.x - tw, ty); c.lineTo(base.x + tw, ty); c.lineTo(base.x, ty - h * 0.42); c.closePath(); c.fill();
    }
  }

  drawCloud(cloud, course) {
    const p = this.project(cloud); if (!p) return;
    const c = this.ctx, w = cloud.s * p.s;
    if (w < 8) return;
    c.fillStyle = course.night > 0.4 ? 'rgba(190,205,230,0.30)' : 'rgba(255,250,242,0.52)';
    for (const [ox, oy, r] of [[-0.4, 0.06, 0.34], [0, -0.08, 0.46], [0.42, 0.05, 0.36], [0.12, 0.12, 0.4]]) {
      c.beginPath(); c.ellipse(p.x + ox * w, p.y + oy * w, r * w, r * w * 0.42, 0, 0, 7); c.fill();
    }
  }

  drawRing(ring, i, state) {
    const { course, nextRing, time } = state;
    const isNext = i === nextRing, done = ring.passed;
    const right = { x: Math.cos(ring.heading), z: Math.sin(ring.heading) };
    const pts = [];
    for (let k = 0; k <= 30; k++) {
      const a = (k / 30) * Math.PI * 2;
      pts.push({ x: ring.x + right.x * Math.cos(a) * ring.r, y: ring.y + Math.sin(a) * ring.r, z: ring.z + right.z * Math.cos(a) * ring.r });
    }
    const c = this.ctx;
    const centre = this.project(ring);
    if (isNext && centre) {
      const pulse = 0.1 + 0.05 * Math.sin(time * 4);
      c.fillStyle = course.ringNext; c.globalAlpha = pulse;
      c.beginPath(); c.arc(centre.x, centre.y, ring.r * centre.s, 0, 7); c.fill(); c.globalAlpha = 1;
    }
    const projected = pts.map((p) => this.project(p));
    if (projected.some((p) => !p)) return;
    c.strokeStyle = done ? 'rgba(140,220,160,0.4)' : isNext ? course.ringNext : course.ring;
    c.globalAlpha = done ? 0.5 : isNext ? 1 : 0.72;
    c.lineWidth = clamp((isNext ? 2.6 : 1.7) * (centre ? centre.s : 1), 2, 15);
    c.shadowColor = course.ring; c.shadowBlur = isNext ? 18 : 7;
    c.beginPath(); c.moveTo(projected[0].x, projected[0].y);
    for (const p of projected) c.lineTo(p.x, p.y);
    c.stroke(); c.shadowBlur = 0; c.globalAlpha = 1;
    // Lantern beads around the hoop.
    if (centre && centre.z < 1500) {
      c.fillStyle = isNext ? '#fff6d8' : course.ring;
      for (let k = 0; k < 8; k++) {
        const p = projected[Math.floor(k * 30 / 8)];
        c.beginPath(); c.arc(p.x, p.y, clamp(1.1 * centre.s, 1.5, 6), 0, 7); c.fill();
      }
    }
  }

  drawLantern(l, state) {
    const bob = Math.sin(state.time * 1.6 + l.phase) * 3;
    const p = this.project({ x: l.x, y: l.y + bob, z: l.z });
    if (!p) return;
    const c = this.ctx, r = clamp(3.4 * p.s, 2, 20);
    const glow = c.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 3.2);
    glow.addColorStop(0, 'rgba(255,220,150,0.95)'); glow.addColorStop(0.35, 'rgba(255,180,90,0.45)'); glow.addColorStop(1, 'transparent');
    c.fillStyle = glow; c.beginPath(); c.arc(p.x, p.y, r * 3.2, 0, 7); c.fill();
    c.fillStyle = '#ffdf9e'; c.beginPath(); c.ellipse(p.x, p.y, r * 0.72, r, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(160,90,40,0.8)'; c.lineWidth = Math.max(1, r * 0.1);
    c.beginPath(); c.ellipse(p.x, p.y, r * 0.72, r, 0, 0, 7); c.stroke();
    c.fillStyle = '#8a4a2e'; c.fillRect(p.x - r * 0.4, p.y - r * 1.18, r * 0.8, r * 0.22);
  }

  // The player's aircraft as shaded polygons: cream fuselage, ember wings, lantern pods.
  drawAircraft(state) {
    const { plane, time } = state;
    const b = basis(plane.heading, plane.pitch, plane.roll);
    const local = (x, y, z) => ({
      x: plane.x + b.right.x * x + b.up.x * y + b.fwd.x * z,
      y: plane.y + b.right.y * x + b.up.y * y + b.fwd.y * z,
      z: plane.z + b.right.z * x + b.up.z * y + b.fwd.z * z,
    });
    const cream = '#f2e7d0', ember = '#d96a3c', dark = '#33404e', teal = '#2e6e6a';
    const faces = [];
    const face = (pts, col) => faces.push({ pts: pts.map(([x, y, z]) => local(x, y, z)), col });
    // Fuselage: three tapered sections.
    const sections = [[-8.5, 0.55], [-3, 1.35], [2.5, 1.7], [6.4, 1.25]];
    for (let s = 0; s < sections.length - 1; s++) {
      const [z1, r1] = sections[s], [z2, r2] = sections[s + 1];
      for (let k = 0; k < 8; k++) {
        const a1 = k / 8 * Math.PI * 2, a2 = (k + 1) / 8 * Math.PI * 2;
        const shadeF = 0.72 + 0.4 * Math.max(0, Math.sin((a1 + a2) / 2));
        face([[Math.cos(a1) * r1, Math.sin(a1) * r1, z1], [Math.cos(a2) * r1, Math.sin(a2) * r1, z1],
          [Math.cos(a2) * r2, Math.sin(a2) * r2, z2], [Math.cos(a1) * r2, Math.sin(a1) * r2, z2]],
          shade(k % 2 ? cream : '#e8d9bc', shadeF));
      }
    }
    // Main wing with ember tips and a teal stripe.
    face([[-12.5, 0.4, 0.6], [12.5, 0.4, 0.6], [11.8, 0.4, 3.4], [-11.8, 0.4, 3.4]], ember);
    face([[-12.5, 0.15, 0.6], [12.5, 0.15, 0.6], [12.5, 0.4, 0.6], [-12.5, 0.4, 0.6]], shade(ember, 0.7));
    face([[-12.5, 0.45, 1.7], [12.5, 0.45, 1.7], [12.1, 0.45, 2.5], [-12.1, 0.45, 2.5]], teal);
    // Tailplane and fin.
    face([[-5.4, 0.7, -8.6], [5.4, 0.7, -8.6], [4.8, 0.7, -6.6], [-4.8, 0.7, -6.6]], ember);
    face([[0, 0.6, -8.8], [0, 4.4, -8.4], [0, 4.1, -6.2], [0, 0.8, -5.8]], teal);
    face([[0.14, 0.6, -8.8], [0.14, 4.4, -8.4], [0.14, 4.1, -6.2], [0.14, 0.8, -5.8]], shade(teal, 1.25));
    // Canopy.
    face([[-1.05, 1.2, 0.4], [1.05, 1.2, 0.4], [0.8, 1.5, 3.6], [-0.8, 1.5, 3.6]], '#9fd4e8');
    face([[-1.05, 1.2, 0.4], [-0.8, 1.5, 3.6], [0, 2.35, 2.0]], '#c4e6f2');
    face([[1.05, 1.2, 0.4], [0, 2.35, 2.0], [0.8, 1.5, 3.6]], '#7ab8d4');
    // Landing gear legs and wheels.
    if (plane.gear > 0.05) {
      const g = plane.gear;
      for (const s of [-1, 1]) {
        face([[s * 2.2, -1, 2.2], [s * 3.1, -1 - 2.6 * g, 2.2], [s * 3.5, -1 - 2.6 * g, 2.2], [s * 2.6, -1, 2.2]], dark);
        face([[s * 3.1, -3.9 * g - 0.4, 1.5], [s * 3.1, -3.9 * g - 0.4, 3.0], [s * 3.1, -2.6 * g - 0.6, 3.0], [s * 3.1, -2.6 * g - 0.6, 1.5]], '#22262c');
      }
      face([[-0.25, -1, 5.6], [0.25, -1, 5.6], [0.25, -1 - 2.2 * g, 5.6], [-0.25, -1 - 2.2 * g, 5.6]], dark);
    }
    faces.sort((a, b2) => this.dist(b2.pts[0]) - this.dist(a.pts[0]));
    for (const f of faces) this.poly(f.pts, f.col.startsWith('#') ? f.col : f.col);
    // Propeller blur disc and spinner.
    const nose = this.project(local(0, 0, 7.1));
    if (nose) {
      const c = this.ctx, r = 3.1 * nose.s;
      c.fillStyle = 'rgba(40,44,52,0.16)';
      c.beginPath(); c.ellipse(nose.x, nose.y, r * 0.32, r, plane.roll, 0, 7); c.fill();
      c.strokeStyle = 'rgba(240,230,210,0.5)'; c.lineWidth = 2;
      c.beginPath(); c.ellipse(nose.x, nose.y, r * 0.32, r, plane.roll, 0, 7); c.stroke();
      const a = time * 55;
      c.strokeStyle = 'rgba(30,32,38,0.85)'; c.lineWidth = Math.max(2, r * 0.09);
      c.beginPath();
      c.moveTo(nose.x + Math.cos(a) * r * 0.3, nose.y + Math.sin(a) * r);
      c.lineTo(nose.x - Math.cos(a) * r * 0.3, nose.y - Math.sin(a) * r);
      c.stroke();
      c.fillStyle = ember; c.beginPath(); c.arc(nose.x, nose.y, Math.max(2, r * 0.16), 0, 7); c.fill();
    }
    // Glowing lantern pods on the wingtips.
    const c = this.ctx;
    for (const s of [-1, 1]) {
      const p = this.project(local(s * 12.5, 0.1, 1.9));
      if (!p) continue;
      const r = clamp(1.5 * p.s, 2, 14);
      const glow = c.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 3);
      glow.addColorStop(0, 'rgba(255,215,140,0.95)'); glow.addColorStop(1, 'transparent');
      c.fillStyle = glow; c.beginPath(); c.arc(p.x, p.y, r * 3, 0, 7); c.fill();
      c.fillStyle = '#ffe2a8'; c.beginPath(); c.ellipse(p.x, p.y, r * 0.7, r, 0, 0, 7); c.fill();
    }
    // Exhaust shimmer / speed streaks.
    if (plane.speed > 62) {
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const a = hash2(i, Math.floor(time * 9), 3) * Math.PI * 2;
        const rr = 90 + hash2(i, Math.floor(time * 9), 5) * 260;
        const x = this.W / 2 + Math.cos(a) * rr * 1.5, y = this.H / 2 + Math.sin(a) * rr;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 34, y + Math.sin(a) * 20); c.stroke();
      }
    }
  }

  drawParticles(state) {
    const c = this.ctx;
    for (const p of state.particles) {
      const pr = this.project(p); if (!pr) continue;
      c.globalAlpha = clamp(p.life, 0, 1);
      c.fillStyle = p.col;
      c.beginPath(); c.arc(pr.x, pr.y, clamp(p.size * pr.s, 1, 9), 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }

  // Cockpit: windshield frame, glareshield, lit gauges, yoke and the nose ahead.
  drawCockpit(state) {
    const { plane, course, time } = state;
    const c = this.ctx, W = this.W, H = this.H;
    // Nose and propeller arc.
    c.fillStyle = '#e8d9bc';
    c.beginPath(); c.moveTo(W * 0.40, H * 0.86); c.quadraticCurveTo(W * 0.5, H * 0.70, W * 0.60, H * 0.86);
    c.lineTo(W * 0.60, H); c.lineTo(W * 0.40, H); c.closePath(); c.fill();
    c.fillStyle = '#d96a3c'; c.fillRect(W * 0.49, H * 0.735, W * 0.02, H * 0.13);
    c.strokeStyle = 'rgba(35,38,45,0.35)'; c.lineWidth = 10;
    c.beginPath(); c.ellipse(W / 2, H * 0.72, W * 0.02, H * 0.11, 0, 0, 7); c.stroke();
    const pa = time * 55;
    c.strokeStyle = 'rgba(30,32,38,0.8)'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(W / 2 + Math.cos(pa) * W * 0.017, H * 0.72 + Math.sin(pa) * H * 0.105);
    c.lineTo(W / 2 - Math.cos(pa) * W * 0.017, H * 0.72 - Math.sin(pa) * H * 0.105); c.stroke();
    // Dashboard.
    const dashY = H * 0.78;
    const g = c.createLinearGradient(0, dashY, 0, H);
    g.addColorStop(0, '#2c3542'); g.addColorStop(1, '#161c26');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, H); c.lineTo(0, dashY + 34);
    c.quadraticCurveTo(W * 0.5, dashY - 46, W, dashY + 34); c.lineTo(W, H); c.closePath(); c.fill();
    c.strokeStyle = '#ffb84d'; c.lineWidth = 2; c.globalAlpha = 0.55;
    c.beginPath(); c.moveTo(0, dashY + 34); c.quadraticCurveTo(W * 0.5, dashY - 46, W, dashY + 34); c.stroke();
    c.globalAlpha = 1;
    // Windshield pillars.
    c.fillStyle = '#232b36';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(W * 0.055, 0); c.lineTo(W * 0.16, dashY + 20); c.lineTo(0, dashY + 60); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(W, 0); c.lineTo(W * 0.945, 0); c.lineTo(W * 0.84, dashY + 20); c.lineTo(W, dashY + 60); c.closePath(); c.fill();
    c.fillRect(0, 0, W, 16);
    // Gauges.
    const knots = plane.speed * 1.944;
    const altFt = Math.max(0, (plane.y - RUNWAY.elev)) * 3.281;
    const hdg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
    this.gauge(W * 0.265, H * 0.905, H * 0.072, 'SPEED kt', knots / 220, Math.round(knots));
    this.gauge(W * 0.385, H * 0.905, H * 0.072, 'ALT ft', (altFt % 1000) / 1000, Math.round(altFt));
    this.gauge(W * 0.615, H * 0.905, H * 0.072, 'HEADING', hdg / 360, String(Math.round(hdg)).padStart(3, '0') + '°');
    this.gauge(W * 0.735, H * 0.905, H * 0.072, 'CLIMB', clamp(0.5 + plane.vspeed / 36, 0, 1), (plane.vspeed >= 0 ? '+' : '') + Math.round(plane.vspeed * 197));
    // Artificial horizon in the middle.
    this.horizonGauge(W * 0.5, H * 0.905, H * 0.062, plane.pitch, plane.roll);
    // Throttle quadrant and gear lights.
    c.fillStyle = '#10151e'; roundRect(c, W * 0.795, H * 0.845, W * 0.085, H * 0.13, 10); c.fill();
    c.fillStyle = '#8fa3b8'; c.font = `600 ${Math.round(H * 0.018)}px system-ui`; c.textAlign = 'center';
    c.fillText('THROTTLE', W * 0.837, H * 0.868);
    c.fillStyle = '#2c3542'; c.fillRect(W * 0.828, H * 0.878, 10, H * 0.075);
    c.fillStyle = '#ffb84d';
    c.beginPath(); c.arc(W * 0.837, H * 0.953 - plane.throttle * H * 0.07, 11, 0, 7); c.fill();
    c.fillStyle = '#10151e'; roundRect(c, W * 0.13, H * 0.845, W * 0.085, H * 0.13, 10); c.fill();
    c.fillStyle = '#8fa3b8'; c.fillText('GEAR', W * 0.172, H * 0.868);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = plane.gear > 0.95 ? '#6fe08a' : plane.gear > 0.05 ? '#ffb84d' : '#3a4452';
      c.shadowColor = c.fillStyle; c.shadowBlur = plane.gear > 0.05 ? 10 : 0;
      c.beginPath(); c.arc(W * 0.148 + i * W * 0.024, H * 0.905, 8, 0, 7); c.fill();
    }
    c.shadowBlur = 0;
    c.fillStyle = '#8fa3b8'; c.fillText(plane.flaps ? 'FLAPS DOWN' : 'FLAPS UP', W * 0.172, H * 0.955);
    // Yoke, turning with roll input.
    c.save(); c.translate(W * 0.5, H * 1.02); c.rotate(plane.rollInput * 0.7);
    c.strokeStyle = '#0e1219'; c.lineWidth = 16; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-W * 0.075, -H * 0.055); c.quadraticCurveTo(0, -H * 0.105, W * 0.075, -H * 0.055); c.stroke();
    c.strokeStyle = '#39465a'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-W * 0.075, -H * 0.055); c.quadraticCurveTo(0, -H * 0.105, W * 0.075, -H * 0.055); c.stroke();
    c.restore();
    void course;
  }

  gauge(x, y, r, label, frac, value) {
    const c = this.ctx;
    c.fillStyle = '#0b0f16'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.strokeStyle = '#ffb84d'; c.lineWidth = 2; c.shadowColor = '#ffb84d'; c.shadowBlur = 7;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.shadowBlur = 0;
    c.strokeStyle = 'rgba(200,215,230,0.7)'; c.lineWidth = 2;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      c.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92);
      c.stroke();
    }
    const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    c.strokeStyle = '#ffd98a'; c.lineWidth = 3.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(na) * r * 0.78, y + Math.sin(na) * r * 0.78); c.stroke();
    c.fillStyle = '#ffb84d'; c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill();
    c.fillStyle = '#dfe9f2'; c.font = `700 ${Math.round(r * 0.34)}px system-ui`; c.textAlign = 'center';
    c.fillText(value, x, y + r * 0.52);
    c.fillStyle = '#8fa3b8'; c.font = `600 ${Math.round(r * 0.2)}px system-ui`;
    c.fillText(label, x, y + r * 0.78);
  }

  horizonGauge(x, y, r, pitch, roll) {
    const c = this.ctx;
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip();
    c.translate(x, y); c.rotate(-roll); c.translate(0, pitch * r * 1.4);
    c.fillStyle = '#4a86b8'; c.fillRect(-r * 1.6, -r * 2.2, r * 3.2, r * 2.2);
    c.fillStyle = '#8a6a44'; c.fillRect(-r * 1.6, 0, r * 3.2, r * 2.2);
    c.strokeStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.stroke();
    c.restore();
    c.strokeStyle = '#ffb84d'; c.lineWidth = 2; c.shadowColor = '#ffb84d'; c.shadowBlur = 7;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.shadowBlur = 0;
    c.strokeStyle = '#ffd98a'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - r * 0.55, y); c.lineTo(x - r * 0.18, y); c.lineTo(x, y + r * 0.14);
    c.lineTo(x + r * 0.18, y); c.lineTo(x + r * 0.55, y); c.stroke();
  }

  drawHUD(state) {
    const { plane, course, built, nextRing, score, combo, elapsed, objective } = state;
    const c = this.ctx, W = this.W, H = this.H;
    const knots = Math.round(plane.speed * 1.944);
    const altFt = Math.round(Math.max(0, plane.y - RUNWAY.elev) * 3.281);
    const hdg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
    const panel = (x, y, w, h) => {
      c.fillStyle = 'rgba(10,16,26,0.62)'; roundRect(c, x, y, w, h, 12); c.fill();
      c.strokeStyle = 'rgba(255,184,77,0.5)'; c.lineWidth = 1.5; roundRect(c, x, y, w, h, 12); c.stroke();
    };
    // Score and course, top left.
    panel(18, 16, 248, 92);
    c.textAlign = 'left'; c.fillStyle = '#ffd98a';
    c.font = `800 ${Math.round(H * 0.034)}px system-ui`;
    c.fillText(String(score).padStart(6, '0'), 36, 56);
    c.fillStyle = '#cfe0ee'; c.font = `600 ${Math.round(H * 0.02)}px system-ui`;
    c.fillText(`${course.name} · ${fmtTime(elapsed)} / par ${fmtTime(course.par)}`, 36, 84);
    c.fillStyle = combo > 1 ? '#ffb84d' : '#8fa3b8';
    c.fillText(combo > 1 ? `COMBO ×${combo}` : `Rings ${built.rings.filter((r) => r.passed).length}/${built.rings.length}`, 36, 104 - 4);
    // Objective, top right.
    panel(W - 322, 16, 304, 92);
    c.textAlign = 'right'; c.fillStyle = '#ffd98a'; c.font = `800 ${Math.round(H * 0.026)}px system-ui`;
    c.fillText(objective.title, W - 36, 52);
    c.fillStyle = '#cfe0ee'; c.font = `600 ${Math.round(H * 0.02)}px system-ui`;
    c.fillText(objective.sub, W - 36, 80);
    c.fillStyle = '#8fa3b8'; c.fillText(objective.dist, W - 36, 102);
    // Compass tape, top centre.
    const cw = 380, cx0 = W / 2 - cw / 2;
    panel(cx0, 16, cw, 58);
    c.save(); roundRect(c, cx0, 16, cw, 58, 12); c.clip();
    c.textAlign = 'center';
    for (let d = -60; d <= 60; d += 5) {
      const deg = Math.round((hdg + d) / 5) * 5;
      const x = W / 2 + (deg - hdg) * 3.1;
      const norm = ((deg % 360) + 360) % 360;
      c.strokeStyle = 'rgba(210,225,240,0.8)'; c.lineWidth = norm % 30 === 0 ? 2.5 : 1.2;
      c.beginPath(); c.moveTo(x, 58); c.lineTo(x, norm % 30 === 0 ? 44 : 51); c.stroke();
      if (norm % 30 === 0) {
        c.fillStyle = norm === 0 ? '#ffb84d' : '#dfe9f2';
        c.font = `700 ${Math.round(H * 0.021)}px system-ui`;
        c.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] ?? String(norm / 10).padStart(2, '0'), x, 40);
      }
    }
    c.restore();
    c.fillStyle = '#ffb84d';
    c.beginPath(); c.moveTo(W / 2 - 8, 16); c.lineTo(W / 2 + 8, 16); c.lineTo(W / 2, 29); c.closePath(); c.fill();
    c.font = `800 ${Math.round(H * 0.024)}px system-ui`; c.textAlign = 'center';
    c.fillText(String(Math.round(hdg)).padStart(3, '0') + '°', W / 2, 98);
    // Speed and altitude tapes.
    this.tape(30, H * 0.3, 'SPEED', knots, 'kt', 20);
    this.tape(W - 118, H * 0.3, 'ALTITUDE', altFt, 'ft', 200);
    // Throttle, gear, flaps bottom left (the cockpit dashboard carries its own).
    if (state.camMode !== 'cockpit') { panel(18, H - 118, 196, 100);
    c.textAlign = 'left'; c.fillStyle = '#8fa3b8'; c.font = `600 ${Math.round(H * 0.018)}px system-ui`;
    c.fillText('THROTTLE  W/S', 34, H - 92);
    c.fillStyle = '#2c3542'; roundRect(c, 34, H - 84, 164, 14, 7); c.fill();
    c.fillStyle = plane.throttle > 0.92 ? '#ff8a5c' : '#ffb84d';
    roundRect(c, 34, H - 84, 164 * plane.throttle, 14, 7); c.fill();
    c.fillStyle = '#cfe0ee'; c.font = `600 ${Math.round(H * 0.019)}px system-ui`;
    c.fillText(`GEAR ${plane.gear > 0.95 ? 'DOWN' : plane.gear > 0.05 ? '…' : 'UP'} (G)   FLAPS ${plane.flaps ? 'DOWN' : 'UP'} (F)`, 34, H - 44);
    c.fillStyle = '#8fa3b8';
    c.fillText(`V/S ${plane.vspeed >= 0 ? '+' : ''}${Math.round(plane.vspeed * 197)} ft/min`, 34, H - 24);
    this.minimap(state, W - 96, H - 96, 78); }
    // Next-target direction arrow around the reticle.
    const target = nextRing < built.rings.length ? built.rings[nextRing] : { x: RUNWAY.x, y: RUNWAY.elev + 60, z: RUNWAY.z };
    const bearing = Math.atan2(target.x - plane.x, -(target.z - plane.z));
    const rel = wrapAngle(bearing - plane.heading);
    const ax = W / 2 + Math.sin(rel) * 120, ay = H / 2 - Math.cos(rel) * 86;
    c.save(); c.translate(ax, ay); c.rotate(rel);
    c.fillStyle = course.ringNext; c.shadowColor = course.ring; c.shadowBlur = 12;
    c.beginPath(); c.moveTo(0, -15); c.lineTo(10, 9); c.lineTo(0, 3); c.lineTo(-10, 9); c.closePath(); c.fill();
    c.restore(); c.shadowBlur = 0;
    // Centre reticle.
    c.strokeStyle = 'rgba(255,220,150,0.9)'; c.lineWidth = 2;
    c.beginPath(); c.arc(W / 2, H / 2, 17, 0, 7); c.stroke();
    c.beginPath();
    c.moveTo(W / 2 - 30, H / 2); c.lineTo(W / 2 - 20, H / 2);
    c.moveTo(W / 2 + 20, H / 2); c.lineTo(W / 2 + 30, H / 2);
    c.moveTo(W / 2, H / 2 - 30); c.lineTo(W / 2, H / 2 - 20);
    c.stroke();
    // Banner message and warnings.
    if (state.msgT > 0) {
      c.globalAlpha = clamp(state.msgT, 0, 1);
      c.textAlign = 'center'; c.fillStyle = '#ffe9bb';
      c.font = `800 ${Math.round(H * 0.042)}px system-ui`;
      c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 12;
      c.fillText(state.msg, W / 2, H * 0.2);
      c.shadowBlur = 0; c.globalAlpha = 1;
    }
    const warnings = [];
    if (plane.speed < 30 && plane.y > terrainHeight(plane.x, plane.z, course) + 26) warnings.push('STALL — nose down, add power');
    if (state.objective.landing && plane.gear < 0.95) warnings.push('GEAR UP — press G before landing');
    if (plane.y - terrainHeight(plane.x, plane.z, course) < 55 && plane.vspeed < -9) warnings.push('SINK RATE');
    warnings.forEach((w, i) => {
      c.textAlign = 'center'; c.fillStyle = Math.sin(state.time * 6) > 0 ? '#ff7a5c' : '#ffd0c0';
      c.font = `800 ${Math.round(H * 0.026)}px system-ui`;
      c.fillText('⚠ ' + w, W / 2, H * 0.3 + i * 34);
    });
  }

  tape(x, y, label, value, unit, step) {
    const c = this.ctx, H = this.H, h = H * 0.34;
    c.fillStyle = 'rgba(10,16,26,0.55)'; roundRect(c, x, y, 88, h, 12); c.fill();
    c.strokeStyle = 'rgba(255,184,77,0.45)'; c.lineWidth = 1.5; roundRect(c, x, y, 88, h, 12); c.stroke();
    c.save(); roundRect(c, x, y, 88, h, 12); c.clip();
    c.textAlign = 'center';
    const base = Math.round(value / step) * step;
    for (let v = base - step * 5; v <= base + step * 5; v += step) {
      if (v < 0) continue;
      const yy = y + h / 2 - (v - value) / step * (h / 11);
      c.fillStyle = 'rgba(205,222,238,0.85)'; c.font = `600 ${Math.round(H * 0.019)}px system-ui`;
      c.fillText(String(v), x + 44, yy + 6);
      c.strokeStyle = 'rgba(205,222,238,0.5)';
      c.beginPath(); c.moveTo(x + 8, yy); c.lineTo(x + 20, yy); c.moveTo(x + 68, yy); c.lineTo(x + 80, yy); c.stroke();
    }
    c.restore();
    c.fillStyle = '#ffb84d'; roundRect(c, x + 6, y + h / 2 - 19, 76, 38, 9); c.fill();
    c.fillStyle = '#1a1206'; c.font = `800 ${Math.round(H * 0.028)}px system-ui`; c.textAlign = 'center';
    c.fillText(String(value), x + 44, y + h / 2 + 8);
    c.fillStyle = '#8fa3b8'; c.font = `600 ${Math.round(H * 0.017)}px system-ui`;
    c.fillText(`${label} ${unit}`, x + 44, y - 10);
  }

  minimap(state, cx, cy, r) {
    const { plane, built, nextRing, course } = state;
    const c = this.ctx, scale = r / 2400;
    c.fillStyle = 'rgba(10,18,28,0.66)'; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,184,77,0.55)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
    c.save(); c.beginPath(); c.arc(cx, cy, r - 2, 0, 7); c.clip();
    // River trace.
    c.strokeStyle = 'rgba(90,160,205,0.8)'; c.lineWidth = 5; c.beginPath();
    for (let z = -2400; z <= 2400; z += 160) {
      const x = cx + riverX(z) * scale, y = cy + z * scale;
      if (z === -2400) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
    // Runway.
    c.fillStyle = '#dfe9f2';
    c.fillRect(cx + RUNWAY.x * scale - 2.5, cy + (RUNWAY.z - RUNWAY.length / 2) * scale, 5, RUNWAY.length * scale);
    // Rings.
    built.rings.forEach((ring, i) => {
      c.fillStyle = ring.passed ? '#6fe08a' : i === nextRing ? course.ringNext : 'rgba(255,184,77,0.65)';
      c.beginPath(); c.arc(cx + ring.x * scale, cy + ring.z * scale, i === nextRing ? 5 : 3.2, 0, 7); c.fill();
    });
    // Plane arrow.
    c.save(); c.translate(cx + plane.x * scale, cy + plane.z * scale); c.rotate(plane.heading);
    c.fillStyle = '#fff'; c.strokeStyle = '#d96a3c'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke();
    c.restore();
    c.restore();
    c.fillStyle = '#ffd98a'; c.font = `700 ${Math.round(this.H * 0.018)}px system-ui`; c.textAlign = 'center';
    c.fillText('N', cx, cy - r + 16);
  }
}

export function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
