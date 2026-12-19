// Lantern Skies — Ember Valley Flight. Game state, flight model, input, objectives and screens.
// Thread the glowing rings over the valley, gather floating lanterns, then land on the runway.
import { COURSES, RUNWAY, buildCourse, terrainHeight, clamp, lerp, wrapAngle, medalFor } from './world.js';
import { Renderer, basis, roundRect, fmtTime } from './render.js';
import { Sound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const renderer = new Renderer(ctx);
const sound = new Sound();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  screen: 'title', // title | help | flying | paused | crashed | landed
  courseIndex: 0, course: COURSES[0], built: buildCourse(COURSES[0]),
  plane: null, camMode: 'chase', time: 0, elapsed: 0,
  score: 0, combo: 0, comboT: 0, nextRing: 0, lanternsGot: 0,
  msg: '', msgT: 0, particles: [], shake: 0, objective: { title: '', sub: '', dist: '', landing: false },
  landingScore: 0, crashReason: '', unlocked: 1, best: {}, warnT: 0, autopilot: true,
};
const keys = new Set();
const mouse = { x: 0.5, y: 0.5, down: false, active: false };
let buttons = [];

function freshPlane(course) {
  return {
    x: course.start.x, y: course.start.y, z: course.start.z,
    heading: course.start.heading, pitch: 0.02, roll: 0, rollInput: 0, pitchInput: 0,
    speed: 58, throttle: 0.72, gear: 0, gearTarget: 0, flaps: false, vspeed: 0,
    prevRingDist: null, touchdown: 0,
  };
}
function resetCourse(index, screen = 'flying') {
  state.courseIndex = index;
  state.course = COURSES[index];
  state.built = buildCourse(state.course);
  state.plane = freshPlane(state.course);
  state.elapsed = 0; state.score = 0; state.combo = 0; state.comboT = 0;
  state.nextRing = 0; state.lanternsGot = 0; state.particles = [];
  state.msg = ''; state.msgT = 0; state.landingScore = 0; state.shake = 0;
  state.screen = screen;
  state.autopilot = screen === 'title';
  updateObjective();
  banner(screen === 'flying' ? `${state.course.name} — thread the rings!` : '');
}
function banner(text) { state.msg = text; state.msgT = text ? 2.6 : 0; }

function updateObjective() {
  const p = state.plane;
  if (state.nextRing < state.built.rings.length) {
    const ring = state.built.rings[state.nextRing];
    const d = Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z);
    state.objective = {
      title: `RING ${state.nextRing + 1} / ${state.built.rings.length}`,
      sub: 'Fly through the glowing hoop', dist: `${Math.round(d)} m ahead`, landing: false,
    };
  } else {
    const d = Math.hypot(RUNWAY.x - p.x, RUNWAY.z - p.z);
    state.objective = {
      title: 'LAND ON THE RUNWAY', sub: 'Gear down (G) · flaps (F) · gentle sink',
      dist: `${Math.round(d)} m to the strip`, landing: true,
    };
  }
}

function burst(x, y, z, col, n = 26, spread = 16) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * Math.PI;
    state.particles.push({
      x, y, z, col, life: 0.9 + Math.random() * 0.5, size: 1.6 + Math.random() * 2.2,
      vx: Math.cos(a) * Math.cos(e) * spread, vy: Math.sin(e) * spread + 4, vz: Math.sin(a) * Math.cos(e) * spread,
    });
  }
}

// ---------- flight model ----------
function stepFlight(dt) {
  const p = state.plane, course = state.course;
  let pitchIn = 0, rollIn = 0;
  if (state.autopilot) {
    // Title-screen autopilot: gentle circuit toward the next ring.
    const ring = state.built.rings[Math.min(state.nextRing, state.built.rings.length - 1)];
    const want = Math.atan2(ring.x - p.x, -(ring.z - p.z));
    rollIn = clamp(wrapAngle(want - p.heading) * 1.4, -0.7, 0.7);
    pitchIn = clamp((ring.y - p.y) / 260, -0.4, 0.4);
    p.throttle = lerp(p.throttle, 0.68, dt);
    if (Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z) < ring.r + 30) {
      state.nextRing = (state.nextRing + 1) % state.built.rings.length;
    }
  } else {
    if (keys.has('arrowup')) pitchIn += 1;
    if (keys.has('arrowdown')) pitchIn -= 1;
    if (keys.has('arrowleft') || keys.has('a')) rollIn -= 1;
    if (keys.has('arrowright') || keys.has('d')) rollIn += 1;
    if (mouse.active && state.screen === 'flying') {
      rollIn += clamp((mouse.x - 0.5) * 2.6, -1, 1);
      pitchIn += clamp((0.5 - mouse.y) * 2.2, -1, 1);
    }
    if (keys.has('w')) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
    if (keys.has('s')) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
    if (keys.has('shift')) p.throttle = clamp(p.throttle + dt * 1.4, 0, 1);
  }
  p.pitchInput = lerp(p.pitchInput, clamp(pitchIn, -1, 1), 1 - Math.exp(-dt * 7));
  p.rollInput = lerp(p.rollInput, clamp(rollIn, -1, 1), 1 - Math.exp(-dt * 7));

  const authority = clamp(p.speed / 46, 0.35, 1.15);
  const targetRoll = p.rollInput * 1.05;
  p.roll = lerp(p.roll, targetRoll, 1 - Math.exp(-dt * 3.2));
  p.pitch = clamp(p.pitch + p.pitchInput * dt * 0.62 * authority, -0.72, 0.66);
  if (Math.abs(p.pitchInput) < 0.05) p.pitch = lerp(p.pitch, 0, 1 - Math.exp(-dt * 0.55));
  // Coordinated turn from bank; a little rudder from roll input at low speed.
  p.heading = wrapAngle(p.heading + Math.sin(p.roll) * dt * (0.62 * authority) + p.rollInput * dt * 0.05);

  // Speed: thrust, drag, gravity along the flight path, flaps and airbrake.
  const thrust = p.throttle * 26;
  const drag = 0.0038 * p.speed * p.speed + (p.flaps ? 3.2 : 0) + (keys.has('b') ? 9 : 0) + (p.gear > 0.5 ? 1.4 : 0);
  const grav = Math.sin(p.pitch) * 17;
  p.speed = clamp(p.speed + (thrust - drag - grav) * dt, 12, 118);
  if (p.speed < 30) p.pitch = clamp(p.pitch - dt * 0.5, -0.72, 0.66); // stall: nose drops

  const b = basis(p.heading, p.pitch, 0);
  const windX = course.wind * Math.sin(state.time * 0.23 + course.seed);
  const gust = course.wind * Math.sin(state.time * 1.7) * 0.35;
  p.x += (b.fwd.x * p.speed + windX) * dt;
  p.z += (b.fwd.z * p.speed + gust) * dt;
  const liftSink = p.flaps ? 1.6 : 0;
  p.vspeed = b.fwd.y * p.speed - Math.max(0, 34 - p.speed) * 0.32 + liftSink * clamp(p.speed / 50, 0, 1);
  p.y += p.vspeed * dt;
  p.y = Math.min(p.y, 1500);
  // Soft world edge: steer back toward the valley.
  const rr = Math.hypot(p.x, p.z);
  if (rr > 3400) {
    const want = Math.atan2(-p.x, p.z);
    p.heading = wrapAngle(p.heading + wrapAngle(want - p.heading) * dt * 0.5);
    if (state.screen === 'flying') banner('Turn back to the valley');
  }
  p.gear = clamp(p.gear + (p.gearTarget - p.gear) * dt * 1.4, 0, 1);
  if (Math.abs(p.gearTarget - p.gear) < 0.02) p.gear = p.gearTarget;

  if (state.screen !== 'flying') return;
  state.elapsed += dt;
  if (state.comboT > 0) { state.comboT -= dt; if (state.comboT <= 0) state.combo = 0; }
  checkRing();
  checkLanterns();
  checkGround(dt);
  updateObjective();
}

function checkRing() {
  const p = state.plane;
  if (state.nextRing >= state.built.rings.length) return;
  const ring = state.built.rings[state.nextRing];
  // Distance to the hoop plane along its facing, and radial offset inside it.
  const nx = Math.sin(ring.heading), nz = -Math.cos(ring.heading);
  const along = (p.x - ring.x) * nx + (p.z - ring.z) * nz;
  const radial = Math.hypot(p.x - ring.x - along * nx, p.y - ring.y, p.z - ring.z - along * nz);
  if (p.prevRingDist !== null && Math.sign(along) !== Math.sign(p.prevRingDist) && Math.abs(along) < 60) {
    if (radial <= ring.r) {
      ring.passed = true;
      state.combo = Math.min(state.combo + 1, 8); state.comboT = 14;
      const gained = 500 + state.combo * 100 + Math.max(0, Math.round((ring.r - radial) * 6));
      state.score += gained;
      burst(ring.x, ring.y, ring.z, '#ffd98a', 34, 20);
      sound.ring(state.combo);
      state.nextRing++;
      p.prevRingDist = null;
      banner(state.nextRing >= state.built.rings.length ? 'All rings! Land on the runway' : `Ring! +${gained}${state.combo > 1 ? `  combo ×${state.combo}` : ''}`);
      if (state.nextRing < state.built.rings.length && !state.plane.gearTarget && state.nextRing === state.built.rings.length - 1) {
        state.plane.gearTarget = 1; // helpful: gear drops for the final approach
      }
      return;
    } else if (radial <= ring.r * 1.9) {
      state.combo = 0;
      banner('Missed the hoop — circle back');
      sound.warn();
    }
  }
  p.prevRingDist = along;
}

function checkLanterns() {
  const p = state.plane;
  for (const l of state.built.lanterns) {
    if (l.taken) continue;
    if (Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) < 34) {
      l.taken = true; state.lanternsGot++;
      state.score += 150;
      burst(l.x, l.y, l.z, '#ffdf9e', 18, 10);
      sound.lantern();
      banner('Lantern gathered +150');
    }
  }
}

function checkGround(dt) {
  const p = state.plane;
  const ground = terrainHeight(p.x, p.z, state.course);
  const gearClear = p.gear > 0.9 ? 4.2 : 1.6;
  if (p.y > ground + gearClear) { p.touchdown = 0; return; }
  const onRunway = Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 + 6
    && Math.abs(p.z - RUNWAY.z) < RUNWAY.length / 2;
  const aligned = Math.abs(wrapAngle(p.heading)) < 0.35 || Math.abs(wrapAngle(p.heading - Math.PI)) < 0.35;
  if (onRunway && p.gear > 0.9 && aligned && p.vspeed > -13 && Math.abs(p.roll) < 0.4) {
    // Touchdown: grade it, roll out, then finish when slow or stopped.
    if (p.touchdown === 0) {
      const sinkScore = clamp(100 - Math.abs(p.vspeed + 2) * 9, 0, 100);
      const centreScore = clamp(100 - Math.abs(p.x - RUNWAY.x) * 3.2, 0, 100);
      const speedScore = clamp(100 - Math.max(0, p.speed - 42) * 2.4, 0, 100);
      state.landingScore = Math.round(sinkScore * 0.45 + centreScore * 0.3 + speedScore * 0.25);
      state.score += state.landingScore * 10;
      if (state.nextRing >= state.built.rings.length) state.score += Math.max(0, Math.round((state.course.par - state.elapsed) * 12));
      burst(p.x, p.y + 2, p.z, '#e8e4d8', 22, 9);
      sound.thud(false);
      banner(state.landingScore >= 85 ? 'Butter landing!' : state.landingScore >= 60 ? 'Smooth touchdown' : 'Firm arrival');
    }
    p.touchdown += dt;
    p.y = ground + gearClear;
    p.pitch = lerp(p.pitch, 0.01, dt * 4); p.roll = lerp(p.roll, 0, dt * 4);
    p.throttle = Math.max(0, p.throttle - dt * 0.8);
    p.speed = Math.max(0, p.speed - dt * (keys.has('b') ? 26 : 11));
    if (p.speed < 6 || p.touchdown > 9) finishLanding();
  } else {
    crash(onRunway && p.gear <= 0.9 ? 'Belly landing — the gear was up (G)'
      : onRunway && !aligned ? 'Touched down across the strip'
      : p.vspeed <= -13 ? 'Came down far too hard'
      : 'Met the terrain');
  }
}

function finishLanding() {
  state.screen = 'landed';
  const medal = medalFor(state.score, state.elapsed, state.course.par,
    state.built.rings.filter((r) => r.passed).length, state.built.rings.length, state.landingScore);
  state.medal = medal;
  const prev = state.best[state.course.id];
  if (!prev || state.score > prev) state.best[state.course.id] = state.score;
  if (state.courseIndex + 1 < COURSES.length) state.unlocked = Math.max(state.unlocked, state.courseIndex + 2);
  sound.fanfare();
  burst(state.plane.x, state.plane.y + 14, state.plane.z, '#ffd98a', 60, 26);
}
function crash(reason) {
  state.screen = 'crashed'; state.crashReason = reason; state.shake = 1;
  sound.thud(true);
  burst(state.plane.x, state.plane.y + 4, state.plane.z, '#ff9a5c', 46, 22);
  burst(state.plane.x, state.plane.y + 4, state.plane.z, '#8a8f96', 30, 13);
}

// ---------- rendering ----------
function draw() {
  const W = canvas.width, H = canvas.height;
  renderer.resize(W, H);
  const p = state.plane;
  let camPos, camHeading = p.heading, camPitch = p.pitch, camRoll = p.roll;
  if (state.screen === 'title' || state.screen === 'help') {
    const a = state.titleAngle ?? state.time * 0.12;
    camPos = { x: p.x + Math.sin(a) * 82, y: p.y + 20, z: p.z + Math.cos(a) * 82 };
    camHeading = Math.atan2(p.x - camPos.x, -(p.z - camPos.z));
    camPitch = -0.1; camRoll = 0;
  } else if (state.camMode === 'cockpit') {
    const b = basis(p.heading, p.pitch, p.roll);
    camPos = { x: p.x + b.fwd.x * 3.4 + b.up.x * 2.4, y: p.y + b.fwd.y * 3.4 + b.up.y * 2.4, z: p.z + b.fwd.z * 3.4 + b.up.z * 2.4 };
  } else {
    const b = basis(p.heading, p.pitch, p.roll);
    camPos = {
      x: p.x - b.fwd.x * 43 + b.up.x * 12.5,
      y: p.y - b.fwd.y * 43 + b.up.y * 12.5,
      z: p.z - b.fwd.z * 43 + b.up.z * 12.5,
    };
    camPitch = p.pitch - 0.055; camRoll = p.roll * 0.55;
  }
  if (state.shake > 0) {
    camPos.x += (Math.random() - 0.5) * state.shake * 3;
    camPos.y += (Math.random() - 0.5) * state.shake * 3;
  }
  renderer.setCamera(camPos, camHeading, camPitch, camRoll);
  renderer.drawSky(state.course, camHeading, camPitch, state.time);
  renderer.drawTerrain(state);
  renderer.drawRunway(state);
  renderer.drawObjects(state);
  renderer.drawParticles(state);
  if (!(state.screen !== 'title' && state.camMode === 'cockpit')) renderer.drawAircraft(state);
  if (state.screen === 'flying' || state.screen === 'paused') {
    if (state.camMode === 'cockpit') renderer.drawCockpit(state);
    renderer.drawHUD(state);
  }
  buttons = [];
  if (state.screen === 'title') drawTitle();
  else if (state.screen === 'help') drawHelp();
  else if (state.screen === 'paused') drawPaused();
  else if (state.screen === 'crashed') drawEnd(false);
  else if (state.screen === 'landed') drawEnd(true);
}

function panelBox(x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(9,15,25,${alpha})`; roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,77,0.65)'; ctx.lineWidth = 2; roundRect(ctx, x, y, w, h, 20); ctx.stroke();
}
function button(x, y, w, h, label, action, primary = false) {
  const hover = mouse.px >= x && mouse.px <= x + w && mouse.py >= y && mouse.py <= y + h;
  ctx.fillStyle = primary ? (hover ? '#ffc06a' : '#ffb84d') : hover ? 'rgba(70,90,115,0.95)' : 'rgba(28,40,56,0.92)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.8)'; ctx.lineWidth = 1.5; roundRect(ctx, x, y, w, h, 14); ctx.stroke();
  ctx.fillStyle = primary ? '#241505' : '#e8f0f8';
  ctx.font = `800 ${Math.round(canvas.height * 0.026)}px system-ui`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  buttons.push({ x, y, w, h, action });
}

function drawTitle() {
  const W = canvas.width, H = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(8,14,26,0.42)'); grad.addColorStop(0.55, 'rgba(8,14,26,0.08)'); grad.addColorStop(1, 'rgba(8,14,26,0.55)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb84d'; ctx.font = `700 ${Math.round(H * 0.024)}px system-ui`;
  ctx.fillText('✦  A  D A W N   P A T R O L   O V E R   E M B E R   V A L L E Y  ✦', W / 2, H * 0.13);
  ctx.fillStyle = '#fff6e0'; ctx.font = `900 ${Math.round(H * 0.105)}px Georgia, serif`;
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 22;
  ctx.fillText('LANTERN SKIES', W / 2, H * 0.245);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe2a8'; ctx.font = `italic 600 ${Math.round(H * 0.03)}px Georgia, serif`;
  ctx.fillText('Thread the glowing rings, gather the lanterns, land before the light goes.', W / 2, H * 0.305);
  // Course cards.
  const cw = W * 0.245, ch = H * 0.185, y0 = H * 0.56;
  COURSES.forEach((course, i) => {
    const x = W / 2 + (i - 1) * (cw + 22) - cw / 2;
    const locked = i + 1 > state.unlocked;
    const selected = i === state.courseIndex;
    ctx.fillStyle = selected ? 'rgba(52,38,18,0.88)' : 'rgba(10,17,28,0.78)';
    roundRect(ctx, x, y0, cw, ch, 18); ctx.fill();
    ctx.strokeStyle = selected ? '#ffb84d' : 'rgba(160,180,200,0.4)';
    ctx.lineWidth = selected ? 3 : 1.5; roundRect(ctx, x, y0, cw, ch, 18); ctx.stroke();
    const sky = ctx.createLinearGradient(0, y0 + 14, 0, y0 + ch * 0.52);
    sky.addColorStop(0, course.sky[1]); sky.addColorStop(1, course.sky[3]);
    ctx.fillStyle = sky; roundRect(ctx, x + 14, y0 + 14, cw - 28, ch * 0.4, 10); ctx.fill();
    ctx.fillStyle = course.sun; ctx.beginPath(); ctx.arc(x + cw * 0.72, y0 + ch * 0.3, 13, 0, 7); ctx.fill();
    ctx.fillStyle = course.grass[1];
    ctx.beginPath(); ctx.moveTo(x + 14, y0 + ch * 0.54);
    ctx.quadraticCurveTo(x + cw * 0.4, y0 + ch * 0.3, x + cw - 14, y0 + ch * 0.54); ctx.closePath(); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff2d8';
    ctx.font = `800 ${Math.round(H * 0.028)}px system-ui`;
    ctx.fillText(`${i + 1} · ${course.name}`, x + cw / 2, y0 + ch * 0.72);
    ctx.fillStyle = '#b9cbdd'; ctx.font = `600 ${Math.round(H * 0.019)}px system-ui`;
    ctx.fillText(locked ? '🔒 Land the previous course to unlock' : course.sub, x + cw / 2, y0 + ch * 0.84);
    ctx.fillStyle = '#8fa3b8';
    ctx.fillText(state.best[course.id] ? `Best ${state.best[course.id]}` : `Par ${fmtTime(course.par)} · ${course.rings.length} rings`, x + cw / 2, y0 + ch * 0.94);
    if (!locked) buttons.push({ x, y: y0, w: cw, h: ch, action: () => { resetCourse(i, 'title'); sound.click(); } });
  });
  button(W / 2 - 190, H * 0.795, 250, 62, '▶  TAKE OFF', () => startFlight(), true);
  button(W / 2 + 80, H * 0.795, 150, 62, 'HOW TO FLY', () => { state.screen = 'help'; sound.click(); });
  ctx.fillStyle = 'rgba(225,238,248,0.92)'; ctx.font = `600 ${Math.round(H * 0.02)}px system-ui`; ctx.textAlign = 'center';
  ctx.fillText('Mouse or ← → bank · ↑ ↓ pitch · W/S throttle · G gear · F flaps · C camera · Enter to take off', W / 2, H * 0.925);
}
function startFlight() { sound.ensure(); sound.click(); resetCourse(state.courseIndex, 'flying'); }

function drawHelp() {
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = 'rgba(6,10,18,0.62)'; ctx.fillRect(0, 0, W, H);
  panelBox(W / 2 - 430, H * 0.1, 860, H * 0.8);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd98a';
  ctx.font = `900 ${Math.round(H * 0.045)}px Georgia, serif`;
  ctx.fillText('HOW TO FLY', W / 2, H * 0.185);
  const rows = [
    ['Mouse move', 'Bank and pitch toward the pointer (wheel = throttle)'],
    ['← →  or  A / D', 'Bank left and right — banking is how you turn'],
    ['↑ / ↓', 'Climb and descend'],
    ['W / S  (Shift = full)', 'Throttle up and down'],
    ['G / F / B', 'Landing gear · flaps · airbrake'],
    ['C', 'Chase view ⇄ cockpit with lit gauges'],
    ['P / R / M', 'Pause · restart course · mute'],
    ['The job', 'Fly through each glowing ring in order — the amber arrow and'],
    ['', 'minimap point to it. Floating lanterns are worth +150.'],
    ['The landing', 'After the last ring: gear down, flaps down, slow and gentle,'],
    ['', 'lined up with the strip. Sink rate and centreline are graded.'],
    ['Watch out', 'Too slow and she stalls. Canyon and coast add crosswind.'],
  ];
  ctx.font = `600 ${Math.round(H * 0.024)}px system-ui`;
  rows.forEach(([k, v], i) => {
    const y = H * 0.26 + i * H * 0.042;
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffb84d'; ctx.fillText(k, W / 2 - 24, y);
    ctx.textAlign = 'left'; ctx.fillStyle = '#e2edf6'; ctx.fillText(v, W / 2 + 24, y);
  });
  button(W / 2 - 110, H * 0.8, 220, 56, 'BACK', () => { state.screen = 'title'; sound.click(); }, true);
}
function drawPaused() {
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = 'rgba(6,10,18,0.55)'; ctx.fillRect(0, 0, W, H);
  panelBox(W / 2 - 240, H * 0.3, 480, H * 0.42);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd98a';
  ctx.font = `900 ${Math.round(H * 0.05)}px Georgia, serif`;
  ctx.fillText('PAUSED', W / 2, H * 0.42);
  button(W / 2 - 130, H * 0.47, 260, 56, 'RESUME  (P)', () => { state.screen = 'flying'; }, true);
  button(W / 2 - 130, H * 0.565, 260, 56, 'RESTART  (R)', () => resetCourse(state.courseIndex, 'flying'));
  button(W / 2 - 130, H * 0.66 - 14, 260, 56, 'TITLE', () => resetCourse(state.courseIndex, 'title'));
}
function drawEnd(won) {
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = won ? 'rgba(10,18,12,0.45)' : 'rgba(24,10,8,0.52)'; ctx.fillRect(0, 0, W, H);
  panelBox(W / 2 - 360, H * 0.16, 720, H * 0.68);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffe9bb' : '#ffb59a';
  ctx.font = `900 ${Math.round(H * 0.058)}px Georgia, serif`;
  ctx.fillText(won ? 'SAFE ON THE GROUND' : 'DOWN IN THE VALLEY', W / 2, H * 0.28);
  ctx.fillStyle = '#cfe0ee'; ctx.font = `600 ${Math.round(H * 0.026)}px system-ui`;
  ctx.fillText(won ? `${state.course.name} complete — ${state.medal}` : state.crashReason, W / 2, H * 0.335);
  const ringsHit = state.built.rings.filter((r) => r.passed).length;
  const rows = [
    ['Rings threaded', `${ringsHit} / ${state.built.rings.length}`],
    ['Lanterns gathered', `${state.lanternsGot} / ${state.built.lanterns.length}`],
    ['Flight time', `${fmtTime(state.elapsed)}  (par ${fmtTime(state.course.par)})`],
    ['Landing grade', won ? `${state.landingScore} / 100` : '—'],
    ['SCORE', String(state.score)],
  ];
  rows.forEach(([k, v], i) => {
    const y = H * 0.42 + i * H * 0.055;
    ctx.textAlign = 'right'; ctx.fillStyle = '#8fa3b8';
    ctx.font = `600 ${Math.round(H * 0.025)}px system-ui`; ctx.fillText(k, W / 2 - 26, y);
    ctx.textAlign = 'left'; ctx.fillStyle = i === rows.length - 1 ? '#ffd98a' : '#eef5fb';
    ctx.font = `800 ${Math.round(H * (i === rows.length - 1 ? 0.04 : 0.027))}px system-ui`;
    ctx.fillText(v, W / 2 + 26, y);
  });
  const hasNext = won && state.courseIndex + 1 < COURSES.length;
  if (hasNext) button(W / 2 - 300, H * 0.735, 270, 58, `NEXT: ${COURSES[state.courseIndex + 1].name.toUpperCase()}`, () => resetCourse(state.courseIndex + 1, 'flying'), true);
  button(W / 2 + (hasNext ? 30 : -300), H * 0.735, 270, 58, won ? 'FLY IT AGAIN  (R)' : 'TRY AGAIN  (R)', () => resetCourse(state.courseIndex, 'flying'), !hasNext);
  if (hasNext) button(W / 2 - 90, H * 0.735 + 74, 180, 50, 'TITLE', () => resetCourse(state.courseIndex, 'title'));
  else button(W / 2 + 30, H * 0.735, 270, 58, 'TITLE', () => resetCourse(state.courseIndex, 'title'));
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  sound.ensure();
  if (state.screen === 'title') {
    if (k === 'enter' || k === ' ') startFlight();
    if (k === 'h') state.screen = 'help';
    if (['1', '2', '3'].includes(k) && Number(k) <= state.unlocked) resetCourse(Number(k) - 1, 'title');
  } else if (state.screen === 'help') {
    if (k === 'escape' || k === 'h' || k === 'enter') state.screen = 'title';
  } else if (state.screen === 'flying') {
    if (k === 'p' || k === 'escape') state.screen = 'paused';
    if (k === 'c') { state.camMode = state.camMode === 'chase' ? 'cockpit' : 'chase'; banner(state.camMode === 'cockpit' ? 'Cockpit view' : 'Chase view'); }
    if (k === 'g') { state.plane.gearTarget = state.plane.gearTarget ? 0 : 1; sound.click(); banner(state.plane.gearTarget ? 'Gear down' : 'Gear up'); }
    if (k === 'f') { state.plane.flaps = !state.plane.flaps; sound.click(); banner(state.plane.flaps ? 'Flaps down' : 'Flaps up'); }
    if (k === 'r') resetCourse(state.courseIndex, 'flying');
    if (k === 'm') banner(sound.toggleMute() ? 'Sound off' : 'Sound on');
  } else if (state.screen === 'paused') {
    if (k === 'p' || k === 'escape' || k === 'enter') state.screen = 'flying';
    if (k === 'r') resetCourse(state.courseIndex, 'flying');
  } else if (state.screen === 'crashed' || state.screen === 'landed') {
    if (k === 'r' || k === 'enter') resetCourse(state.courseIndex, 'flying');
    if (k === 'escape') resetCourse(state.courseIndex, 'title');
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.px = (e.clientX - r.left) / r.width * canvas.width;
  mouse.py = (e.clientY - r.top) / r.height * canvas.height;
  mouse.x = mouse.px / canvas.width; mouse.y = mouse.py / canvas.height;
  mouse.active = true;
});
canvas.addEventListener('mouseleave', () => { mouse.active = false; });
canvas.addEventListener('click', () => {
  sound.ensure();
  for (const b of buttons) {
    if (mouse.px >= b.x && mouse.px <= b.x + b.w && mouse.py >= b.y && mouse.py <= b.y + b.h) { b.action(); return; }
  }
});
canvas.addEventListener('wheel', (e) => {
  if (state.screen === 'flying') state.plane.throttle = clamp(state.plane.throttle - Math.sign(e.deltaY) * 0.06, 0, 1);
}, { passive: true });

function fitCanvas() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 720);
  canvas.width = 1280; canvas.height = 720;
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(720 * scale)}px`;
}
addEventListener('resize', fitCanvas);
fitCanvas();

// ---------- screenshot poses (deterministic, for the entry's own screenshots) ----------
function applyShot(name) {
  state.unlocked = 3;
  if (name === 'title') { resetCourse(0, 'title'); state.time = 14; state.titleAngle = 2.55; const p = state.plane; p.x = 120; p.y = 380; p.z = 1250; p.heading = -0.5; p.roll = -0.32; p.pitch = 0.04; }
  if (name === 'chase' || name === 'cockpit' || name === 'landing' || name === 'night') {
    const idx = name === 'night' ? 2 : 0;
    resetCourse(idx, 'flying');
    state.autopilot = false;
    const p = state.plane, ring = state.built.rings[0];
    if (name === 'landing') {
      p.x = 26; p.y = RUNWAY.elev + 95; p.z = RUNWAY.z + 640; p.heading = 0; p.pitch = -0.09;
      p.speed = 44; p.throttle = 0.34; p.gear = 1; p.gearTarget = 1; p.flaps = true; p.vspeed = -4;
      state.nextRing = state.built.rings.length;
      state.built.rings.forEach((r) => { r.passed = true; });
      state.score = 6840; state.elapsed = 128;
    } else {
      p.x = ring.x - Math.sin(ring.heading) * -340; p.z = ring.z + Math.cos(ring.heading) * 340;
      p.x = ring.x + 40; p.y = ring.y + 16; p.z = ring.z + 360;
      p.heading = Math.atan2(ring.x - p.x, -(ring.z - p.z));
      p.pitch = 0.03; p.roll = name === 'cockpit' ? 0.12 : -0.28;
      p.speed = 64; p.throttle = 0.78; p.vspeed = 3;
      state.score = 2450; state.combo = 3; state.elapsed = 47;
    }
    state.camMode = name === 'cockpit' ? 'cockpit' : 'chase';
    state.time = 20;
    updateObjective();
    banner(name === 'landing' ? 'Final approach — gear down' : 'Ring ahead!'); state.msgT = 99;
  }
  if (name === 'win') {
    resetCourse(0, 'flying'); state.autopilot = false;
    state.built.rings.forEach((r) => { r.passed = true; });
    state.nextRing = state.built.rings.length;
    state.score = 9120; state.elapsed = 139; state.lanternsGot = 14; state.landingScore = 92;
    state.plane.x = 4; state.plane.y = RUNWAY.elev + 5; state.plane.z = RUNWAY.z - 60;
    state.plane.heading = 0; state.plane.speed = 0; state.plane.gear = 1; state.plane.gearTarget = 1;
    finishLanding();
    state.time = 24;
  }
}

// ---------- main loop ----------
resetCourse(0, 'title');
if (shot) applyShot(shot);
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  state.time += dt;
  if (state.msgT > 0) state.msgT -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.6);
  if (state.screen !== 'paused') {
    if (!shot) stepFlight(dt);
    else { state.plane.rollInput = state.plane.roll; }
    for (const pt of state.particles) {
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.vy -= 9 * dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
  }
  sound.setFlight(state.plane.throttle, state.plane.speed, state.screen === 'flying');
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small hook for automated smoke tests.
window.__lanternSkies = { state, resetCourse, stepFlight, COURSES };
