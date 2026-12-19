// Lantern Skies — world definition: courses, terrain height field, rings and scenery placement.
// All geography is original and procedural: a river valley, pine ridges, a village and one runway.

export const RUNWAY = { x: 0, z: 900, length: 760, width: 46, heading: 0, elev: 42 };

export const COURSES = [
  {
    id: 'dawn', name: 'Dawn Valley', sub: 'First light over the river bend',
    seed: 7, wind: 0, par: 150,
    sky: ['#2b4a7a', '#7fb2d9', '#f6c98b', '#ffe9c4'], sun: '#fff3cf', fog: '#c8d9e4',
    grass: ['#5d8f4e', '#6fa257', '#87b364', '#a9bd6d'], rock: '#8a7f72', snow: '#f4f7f7',
    water: '#3f7fa8', tree: '#2e5d3a', tree2: '#3c7350', roof: '#a8563c', wall: '#e8dcc4',
    ring: '#ffb84d', ringNext: '#ffe08a', accent: '#ffb84d', night: 0,
    start: { x: 0, y: 300, z: 2100, heading: 0 },
    rings: [
      [0, 300, 1500, 46], [-260, 340, 1050, 44], [-620, 420, 620, 44], [-760, 520, 80, 42],
      [-520, 560, -480, 42], [40, 500, -760, 40], [560, 470, -560, 40], [820, 420, -60, 40],
      [700, 360, 520, 38], [340, 300, 980, 38], [60, 240, 1420, 40],
    ],
  },
  {
    id: 'ember', name: 'Ember Canyon', sub: 'Sunset thermals between red walls',
    seed: 23, wind: 3.2, par: 165,
    sky: ['#3a2b5c', '#8a4a6b', '#e07a4a', '#ffc98a'], sun: '#ffd9a0', fog: '#d9a184',
    grass: ['#8a6a44', '#9c7748', '#b0854e', '#c49a5c'], rock: '#9c5a44', snow: '#e8c9a8',
    water: '#5a7a9c', tree: '#4a5d33', tree2: '#5d7038', roof: '#7a3c2e', wall: '#e0c9a8',
    ring: '#ff8a5c', ringNext: '#ffd28a', accent: '#ff9a5c', night: 0.25,
    start: { x: -900, y: 640, z: 1900, heading: 0.5 },
    rings: [
      [-520, 520, 1400, 42], [-80, 470, 980, 40], [420, 560, 640, 40], [760, 700, 160, 38],
      [620, 820, -420, 38], [120, 760, -760, 36], [-460, 680, -640, 36], [-860, 560, -120, 36],
      [-760, 440, 460, 36], [-300, 360, 920, 36], [40, 280, 1400, 38],
    ],
  },
  {
    id: 'moon', name: 'Moonlit Coast', sub: 'Lanterns lit along a silver shore',
    seed: 41, wind: 1.6, par: 165,
    sky: ['#0b1633', '#1d3358', '#3a5a7a', '#7a9ab5'], sun: '#eef4ff', fog: '#33506e',
    grass: ['#2e4a3e', '#38584a', '#426655', '#52755e'], rock: '#5a6672', snow: '#dfe9f2',
    water: '#1d4a6e', tree: '#1d3d2e', tree2: '#26503c', roof: '#5c3a4a', wall: '#c9c2ae',
    ring: '#7ae0d4', ringNext: '#c4fff4', accent: '#7ae0d4', night: 1,
    start: { x: 900, y: 420, z: 2000, heading: -0.45 },
    rings: [
      [520, 430, 1480, 42], [80, 390, 1080, 40], [-420, 460, 720, 40], [-820, 560, 220, 38],
      [-700, 660, -380, 38], [-180, 620, -780, 36], [420, 560, -700, 36], [860, 480, -180, 36],
      [780, 390, 420, 36], [360, 320, 940, 36], [40, 250, 1400, 38],
    ],
  },
];

export function hash2(x, z, seed = 0) {
  let h = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return h - Math.floor(h);
}

function smoothNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function riverX(z) { return Math.sin(z * 0.00055) * 520 + Math.sin(z * 0.0016 + 1.7) * 140; }

export function terrainHeight(x, z, course) {
  const seed = course.seed;
  const dxRiver = Math.abs(x - riverX(z));
  // Valley floor near the river, rising ridges on both sides.
  const ridge = Math.pow(Math.min(1, dxRiver / 1500), 1.7) * 470;
  const hills = smoothNoise(x / 620, z / 620, seed) * 150
    + smoothNoise(x / 240, z / 240, seed + 3) * 52
    + smoothNoise(x / 90, z / 90, seed + 9) * 16;
  let h = 26 + ridge + hills * (0.25 + Math.min(1, dxRiver / 900));
  // Carve the river channel.
  const channel = Math.exp(-(dxRiver * dxRiver) / (2 * 95 * 95));
  h = h * (1 - channel * 0.82) + 8 * channel;
  // Flatten the airfield plateau around the runway.
  const rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
  const flat = smoothstep(340, 150, rx) * smoothstep(720, 470, rz);
  h = h * (1 - flat) + RUNWAY.elev * flat;
  // Flatten the village shelf east of the river.
  const vx = x - 620, vz = z - 1150;
  const vflat = smoothstep(420, 220, Math.hypot(vx, vz));
  h = h * (1 - vflat * 0.85) + 58 * vflat * 0.85;
  return h;
}

export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Build the runtime course: rings with facing, floating lanterns to collect, houses and clouds.
export function buildCourse(course) {
  const rings = course.rings.map(([x, y, z, r], i, arr) => {
    const prev = i === 0 ? [course.start.x, course.start.y, course.start.z] : arr[i - 1];
    const next = i === arr.length - 1 ? [RUNWAY.x, RUNWAY.elev + 120, RUNWAY.z + 520] : arr[i + 1];
    const dx = next[0] - prev[0], dz = next[2] - prev[2];
    return { x, y, z, r, heading: Math.atan2(dx, -dz), passed: false, index: i };
  });
  const lanterns = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], b = rings[i + 1];
    for (let k = 1; k <= 2; k++) {
      const t = k / 3;
      lanterns.push({
        x: lerp(a.x, b.x, t) + (hash2(i, k, course.seed) - 0.5) * 130,
        y: lerp(a.y, b.y, t) + (hash2(k, i, course.seed) - 0.5) * 60,
        z: lerp(a.z, b.z, t) + (hash2(i + 9, k, course.seed) - 0.5) * 130,
        taken: false, phase: hash2(i, k + 4, course.seed) * Math.PI * 2,
      });
    }
  }
  const houses = [];
  for (let i = 0; i < 42; i++) {
    const a = hash2(i, 3, course.seed) * Math.PI * 2;
    const d = 40 + hash2(i, 5, course.seed) * 300;
    const x = 620 + Math.cos(a) * d, z = 1150 + Math.sin(a) * d * 0.8;
    if (Math.abs(x - RUNWAY.x) < 160 && Math.abs(z - RUNWAY.z) < 560) continue;
    houses.push({ x, z, w: 22 + hash2(i, 7, course.seed) * 20, d: 18 + hash2(i, 11, course.seed) * 16,
      h: 12 + hash2(i, 13, course.seed) * 14, rot: hash2(i, 17, course.seed) * Math.PI });
  }
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (hash2(i, 21, course.seed) - 0.5) * 5200,
      y: 780 + hash2(i, 23, course.seed) * 420,
      z: (hash2(i, 27, course.seed) - 0.5) * 5200,
      s: 140 + hash2(i, 29, course.seed) * 260,
    });
  }
  return { rings, lanterns, houses, clouds };
}

export function medalFor(score, time, par, ringsHit, ringsTotal, landing) {
  if (ringsHit === ringsTotal && landing >= 85 && time <= par) return 'GOLD LANTERN';
  if (ringsHit >= ringsTotal - 1 && landing >= 60) return 'SILVER LANTERN';
  if (landing > 0) return 'BRONZE LANTERN';
  return '—';
}
