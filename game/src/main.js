// Sky Courier — Dawn Run. An original chase-view flight game: thread the golden
// mail rings over a river valley at sunrise, then land on the strip at the end.
// Plain canvas 2D, no libraries, no network. Keyboard, mouse and touch steering.
import { Sound } from './audio.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 19);

// Deterministic RNG so a seed always builds the same valley and ring course.
function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (n) => { const s = Math.sin(n * 127.1 + SEED * 311.7) * 43758.5453; return s - Math.floor(s); };

const COURSE_END = 14200;          // metres from departure to the far fence
const RUNWAY_Z = 13000, RUNWAY_LEN = 1000;
const sound = new Sound();

let rings = [], clouds = [], birds = [];
function buildCourse() {
  const rnd = mulberry(SEED * 7919 + 13);
  rings = [];
  let x = 0, alt = 620;
  for (let i = 0; i < 10; i++) {
    x = clamp(x + (rnd() - 0.5) * 300, -170, 170);
    alt = clamp(alt + (rnd() - 0.5) * 520, 330, 980);
    rings.push({ z: 1300 + i * 1120, x, alt, state: 'wait', id: i + 1 });
  }
  clouds = Array.from({ length: 40 }, () => ({ x: (rnd() - 0.5) * 2600, alt: 1350 + rnd() * 950, z: rnd() * 16000, s: 34 + rnd() * 72 }));
  birds = Array.from({ length: 14 }, (_, i) => ({ x: (rnd() - 0.5) * 500, alt: 500 + rnd() * 500, z: 800 + rnd() * 11000, ph: i * 1.7 }));
}

// Terrain height in feet: a flat valley floor, walls rising on both sides.
function terrainFt(x, z) {
  const wall = Math.max(0, Math.abs(x) - 430);
  return Math.min(1150, wall * wall * 0.016) + Math.max(0, Math.sin(z * 0.0011 + x * 0.004)) * 22 * clamp((Math.abs(x) - 220) / 260, 0, 1);
}
const riverX = (z) => Math.sin(z * 0.00055 + 1.2) * 165;

const S = {};
function reset(mode = 'title') {
  buildCourse();
  Object.assign(S, {
    mode, t: 0, z: 0, x: 0, alt: 620, speed: 96, throttle: 0.72,
    pitch: 0, roll: 0, heading: 90, vsi: 0, score: 0, combo: 0, bestCombo: 0,
    ringsHit: 0, time: 0, msg: '', msgT: 0, shake: 0, particles: [], trail: [],
    landed: null, warnT: 0, gust: 0, flap: false, finished: false,
  });
}
reset(SHOT === 'title' || !SHOT ? 'title' : 'play');
if (SHOT === 'play') { S.z = 1750; S.x = rings[1].x - 40; S.alt = rings[1].alt + 30; S.score = 1450; S.combo = 1; S.ringsHit = 1; rings[0].state = 'hit'; S.time = 31; }
if (SHOT === 'ring') { S.z = rings[3].z - 620; S.x = rings[3].x - 70; S.alt = rings[3].alt - 60; S.roll = 0.35; S.score = 3900; S.combo = 3; S.ringsHit = 3; rings.slice(0, 3).forEach(r => r.state = 'hit'); S.time = 74; }
if (SHOT === 'landing') { S.z = RUNWAY_Z - 780; S.x = 14; S.alt = 225; S.speed = 74; S.throttle = 0.34; S.pitch = -0.22; S.flap = true; S.score = 8200; S.ringsHit = 8; rings.forEach((r, i) => r.state = i < 8 ? 'hit' : 'miss'); S.time = 158; }
if (SHOT === 'title') { S.z = 900; S.alt = 700; }

const keys = {};
let mouseSteer = null;
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true; sound.ensure();
  if (e.code === 'KeyM') flash(sound.toggleMute() ? 'Sound off' : 'Sound on');
  if (e.code === 'KeyF' && S.mode === 'play') { S.flap = !S.flap; flash(S.flap ? 'Flaps down' : 'Flaps up'); }
  if (e.code === 'KeyP' && (S.mode === 'play' || S.mode === 'pause')) S.mode = S.mode === 'play' ? 'pause' : 'play';
  if (e.code === 'KeyR' && S.mode !== 'title') reset('play');
  if ((e.code === 'Enter' || e.code === 'Space') && S.mode === 'title') reset('play');
  if (e.code === 'Enter' && S.mode === 'done') reset('play');
});
addEventListener('keyup', (e) => keys[e.code] = false);
cv.addEventListener('pointerdown', (e) => { sound.ensure(); mouseSteer = pointerPos(e); if (S.mode === 'title') reset('play'); });
cv.addEventListener('pointermove', (e) => { if (mouseSteer) mouseSteer = pointerPos(e); });
addEventListener('pointerup', () => mouseSteer = null);
function pointerPos(e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
document.querySelectorAll('#touch button').forEach(b => {
  const code = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[b.dataset.k];
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); sound.ensure(); if (S.mode === 'title') reset('play'); keys[code] = true; });
  b.addEventListener('pointerup', () => keys[code] = false);
  b.addEventListener('pointerleave', () => keys[code] = false);
});
function flash(text) { S.msg = text; S.msgT = 2.2; }

function update(dt) {
  S.t += dt;
  if (S.msgT > 0) S.msgT -= dt;
  const autopilot = S.mode === 'title';
  if (S.mode !== 'play' && !autopilot) { sound.setFlight(0, 0, false); return; }

  // --- controls: pitch and roll ease toward the pilot's input
  let pitchIn = 0, rollIn = 0;
  if (autopilot) {
    const next = rings.find(r => r.z > S.z + 200) || { x: 0, alt: 650 };
    rollIn = clamp((next.x - S.x) / 160, -0.7, 0.7);
    pitchIn = clamp((next.alt - S.alt) / 420, -0.6, 0.6);
    if (S.z > 9000) reset('title');
  } else {
    if (keys.ArrowUp || keys.KeyW) pitchIn += 1;
    if (keys.ArrowDown || keys.KeyS) pitchIn -= 1;
    if (keys.ArrowLeft || keys.KeyA) rollIn -= 1;
    if (keys.ArrowRight || keys.KeyD) rollIn += 1;
    if (mouseSteer) {
      rollIn = clamp((mouseSteer.x - W / 2) / 260, -1, 1);
      pitchIn = clamp((H * 0.52 - mouseSteer.y) / 220, -1, 1);
    }
    if (keys.ShiftLeft || keys.ShiftRight || keys.Equal) S.throttle = clamp(S.throttle + dt * 0.55, 0, 1);
    if (keys.ControlLeft || keys.ControlRight || keys.Minus) S.throttle = clamp(S.throttle - dt * 0.55, 0, 1);
    S.time += dt;
  }
  S.roll = lerp(S.roll, rollIn, 1 - Math.exp(-dt * 3.2));
  S.pitch = lerp(S.pitch, pitchIn, 1 - Math.exp(-dt * 2.6));

  // --- flight model: thrust, drag, climb bleed, stall
  const targetSpeed = 42 + S.throttle * 96 - S.pitch * 17 - (S.flap ? 13 : 0);
  S.speed = lerp(S.speed, targetSpeed, 1 - Math.exp(-dt * 0.55));
  const stall = S.speed < 55;
  S.gust = Math.sin(S.t * 0.7 + S.z * 0.001) * 0.5 + Math.sin(S.t * 1.9) * 0.3;
  S.vsi = S.pitch * (S.speed - 38) * 26 - (stall ? 900 : 0) + S.gust * 55;
  S.alt += S.vsi * dt / 60;
  S.x += (S.roll * S.speed * 0.62 + S.gust * 4.5) * dt;
  S.x = clamp(S.x, -430, 430);
  S.heading = 90 + S.roll * 34 + clamp(S.x * 0.01, -6, 6);
  S.z += S.speed * 0.514 * dt;
  S.alt = Math.min(S.alt, 2400);

  // wingtip vapour trail
  S.trail.push({ x: S.x, alt: S.alt, z: S.z, roll: S.roll });
  if (S.trail.length > 90) S.trail.shift();
  for (const p of S.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  S.particles = S.particles.filter(p => p.life > 0);
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.4);

  if (autopilot) return;
  sound.setFlight(S.throttle, S.speed, true);

  // --- rings
  for (const r of rings) {
    if (r.state === 'wait' && S.z >= r.z) {
      const dx = (S.x - r.x) / 95, da = (S.alt - r.alt) / 270, d = Math.hypot(dx, da);
      if (d <= 1) {
        r.state = 'hit'; S.ringsHit++; S.combo++; S.bestCombo = Math.max(S.bestCombo, S.combo);
        const pts = Math.round((500 + (1 - d) * 500) * (1 + (S.combo - 1) * 0.25));
        S.score += pts; flash(d < 0.3 ? `Dead centre! +${pts}` : `Ring ${r.id} threaded  +${pts}`);
        sound.ring(S.combo); burst();
      } else {
        r.state = 'miss'; S.combo = 0; flash(`Ring ${r.id} missed`); sound.miss();
      }
    }
  }

  // --- warnings, ground, landing
  const ground = terrainFt(S.x, S.z);
  const onStrip = S.z >= RUNWAY_Z - 40 && S.z <= RUNWAY_Z + RUNWAY_LEN && Math.abs(S.x) < 42;
  if ((stall || S.alt - ground < 130) && S.t - S.warnT > 1.1 && S.alt > ground + 12) {
    S.warnT = S.t; sound.warn();
  }
  if (S.alt <= ground + 6) {
    if (onStrip && ground < 40) return finishLanding();
    if (S.z > RUNWAY_Z + RUNWAY_LEN) return finishLanding(true);
    return crash(ground > 60 ? 'You clipped the valley wall.' : 'You put her down in a field.');
  }
  if (S.z > COURSE_END) return finishLanding(true);
}
function burst() {
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 220;
    S.particles.push({ x: W / 2, y: H * 0.55, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.7 + Math.random() * 0.6, hue: 42 + Math.random() * 26 });
  }
}
function finishLanding(overran = false) {
  if (S.finished) return; S.finished = true; S.mode = 'done';
  const sink = Math.abs(Math.min(0, S.vsi));
  const centre = Math.abs(S.x);
  let grade, bonus;
  if (overran) { grade = 'Ran off the far end'; bonus = 150; }
  else if (sink < 260 && centre < 16 && S.speed < 82) { grade = 'Silk-smooth landing'; bonus = 1500; }
  else if (sink < 520 && centre < 34) { grade = 'Firm but fair landing'; bonus = 900; }
  else { grade = 'A arrival, of sorts'; bonus = 400; }
  const timeBonus = Math.max(0, Math.round((210 - S.time) * 6));
  S.score += bonus + timeBonus;
  S.landed = { grade, bonus, timeBonus, sink: Math.round(sink), centre: Math.round(centre), ok: true };
  sound.thud(); sound.fanfare(); sound.setFlight(0, 0, false);
}
function crash(why) {
  if (S.finished) return; S.finished = true; S.mode = 'done'; S.shake = 1;
  S.landed = { grade: 'The mail did not get through', why, bonus: 0, timeBonus: 0, ok: false };
  sound.thud(); sound.setFlight(0, 0, false);
}

// ---------------- rendering ----------------
const horizonY = () => 318 - S.pitch * 46;
function project(wx, walt, wz) {
  const dz = wz - S.z;
  const f = 680 / (Math.max(dz, -60) + 90);
  return { x: W / 2 + (wx - S.x) * f, y: horizonY() - (walt - S.alt) * 0.30 * f, f, dz };
}
function poly(pts, fill) {
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, horizonY() + 130);
  g.addColorStop(0, '#274b7a'); g.addColorStop(0.45, '#7fa8c9'); g.addColorStop(0.78, '#f6c98b'); g.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun, low over the valley mouth
  const sx = W * 0.72 - S.x * 0.12, sy = horizonY() - 92;
  const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 240);
  glow.addColorStop(0, 'rgba(255,236,190,0.95)'); glow.addColorStop(0.25, 'rgba(255,205,130,0.45)'); glow.addColorStop(1, 'rgba(255,205,130,0)');
  ctx.fillStyle = glow; ctx.fillRect(sx - 250, sy - 250, 500, 500);
  ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fillStyle = '#fff3d6'; ctx.fill();
  drawMountains(0.16, horizonY() - 6, 150, '#5d7ea6', '#e9f1f8');
  drawMountains(0.34, horizonY() + 16, 105, '#47698a', '#d7e6f2');
}
function drawMountains(par, base, height, rock, snow) {
  const off = (-S.x * par * 2.2 - S.z * par * 0.05) % 360;
  for (let i = -1; i < 6; i++) {
    const bx = i * 360 + off, peak = base - height * (0.72 + hash(i * 7 + par * 100) * 0.5);
    poly([{ x: bx - 210, y: base }, { x: bx, y: peak }, { x: bx + 230, y: base }], rock);
    const t = 0.34;
    poly([
      { x: lerp(bx, bx - 210, t), y: lerp(peak, base, t) },
      { x: bx, y: peak },
      { x: lerp(bx, bx + 230, t), y: lerp(peak, base, t) },
      { x: bx + 26, y: lerp(peak, base, t) + 13 }, { x: bx - 8, y: lerp(peak, base, t) + 4 }, { x: bx - 40, y: lerp(peak, base, t) + 15 },
    ], snow);
  }
}

const FIELD = ['#7fae56', '#93ba5e', '#6f9e4e', '#c9b96a', '#86b364', '#a8bf62'];
function drawGround() {
  const seg = 200, z0 = Math.floor((S.z - 240) / seg) * seg;
  // far to near so nearer strips paint over
  for (let i = 34; i >= 0; i--) {
    const za = z0 + i * seg, zb = za + seg;
    for (let c = 0; c < 7; c++) {
      const xa = -1050 + c * 300, xb = xa + 300;
      const p = [project(xa, terrainFt(xa, zb), zb), project(xb, terrainFt(xb, zb), zb),
                 project(xb, terrainFt(xb, za), za), project(xa, terrainFt(xa, za), za)];
      if (p.every(q => q.y < horizonY() - 4)) continue;
      const idx = Math.floor(hash(za * 0.013 + c * 7.7) * FIELD.length) % FIELD.length;
      poly(p, Math.abs(xa) > 430 ? (hash(za * 0.01 + c) > 0.5 ? '#4e7a4c' : '#5d8a52') : FIELD[idx]);
    }
    // river ribbon
    const ra = riverX(za), rb = riverX(zb), wdt = 34;
    poly([project(rb - wdt, 2, zb), project(rb + wdt, 2, zb), project(ra + wdt, 2, za), project(ra - wdt, 2, za)],
      i % 2 ? '#5e97b8' : '#6aa6c4');
    // dirt road beside the river
    const da = ra + 95, db = rb + 95;
    poly([project(db - 7, 2, zb), project(db + 7, 2, zb), project(da + 7, 2, za), project(da - 7, 2, za)], '#c8b088');
  }
  drawRunway();
  drawScatter();
}
function drawRunway() {
  if (S.z < RUNWAY_Z - 6500) return;
  const a = project(-30, 0, RUNWAY_Z), b = project(30, 0, RUNWAY_Z);
  const c = project(30, 0, RUNWAY_Z + RUNWAY_LEN), d = project(-30, 0, RUNWAY_Z + RUNWAY_LEN);
  poly([d, c, b, a], '#3c4148');
  // threshold bars and centreline dashes
  ctx.fillStyle = '#f4f1e6';
  for (let i = -2; i <= 2; i++) {
    const p1 = project(i * 11 - 3, 0, RUNWAY_Z + 26), p2 = project(i * 11 + 3, 0, RUNWAY_Z + 26);
    const p3 = project(i * 11 + 3, 0, RUNWAY_Z + 96), p4 = project(i * 11 - 3, 0, RUNWAY_Z + 96);
    poly([p4, p3, p2, p1], '#f4f1e6');
  }
  for (let z = RUNWAY_Z + 150; z < RUNWAY_Z + RUNWAY_LEN - 60; z += 110) {
    poly([project(-2.4, 0, z + 52), project(2.4, 0, z + 52), project(2.4, 0, z), project(-2.4, 0, z)], '#f4f1e6');
  }
  // edge + PAPI lights
  for (let z = RUNWAY_Z; z <= RUNWAY_Z + RUNWAY_LEN; z += 125) {
    for (const side of [-36, 36]) {
      const p = project(side, 6, z); if (p.dz < 0) continue;
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.f * 2.4, 1.2, 6), 0, 7);
      ctx.fillStyle = '#ffe9a8'; ctx.fill();
    }
  }
  const glide = clamp((S.alt - (RUNWAY_Z - S.z) * 0.16) / 90, -1, 1);
  for (let i = 0; i < 4; i++) {
    const p = project(-58 - i * 9, 8, RUNWAY_Z + 40); if (p.dz < 0) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.f * 3.4, 2, 9), 0, 7);
    ctx.fillStyle = glide > (i - 1.5) * 0.4 ? '#ffffff' : '#ff5040'; ctx.fill();
  }
}
function drawScatter() {
  // trees, farmhouses and a village, placed by hash so the valley is stable
  const seg = 200, z0 = Math.floor(S.z / seg) * seg;
  for (let i = 26; i >= 0; i--) {
    const z = z0 + i * seg;
    for (let k = 0; k < 5; k++) {
      const h1 = hash(z * 0.01 + k * 17), h2 = hash(z * 0.01 + k * 31);
      const x = (h1 - 0.5) * 900 + (h1 > 0.5 ? 130 : -130);
      if (Math.abs(x - riverX(z)) < 60 || (z > RUNWAY_Z - 300 && Math.abs(x) < 90)) continue;
      const p = project(x, terrainFt(x, z), z + h2 * 160);
      if (p.dz < 30 || p.y < horizonY()) continue;
      const s = clamp(p.f * 9, 1, 30);
      if (h2 > 0.82) { // farmhouse
        ctx.fillStyle = '#e8ddc8'; ctx.fillRect(p.x - s * 0.8, p.y - s * 0.7, s * 1.6, s * 0.7);
        poly([{ x: p.x - s, y: p.y - s * 0.7 }, { x: p.x, y: p.y - s * 1.25 }, { x: p.x + s, y: p.y - s * 0.7 }], '#9c4a38');
        ctx.fillStyle = '#ffd98a'; ctx.fillRect(p.x - s * 0.16, p.y - s * 0.42, s * 0.32, s * 0.3);
      } else { // pine
        ctx.fillStyle = '#5a4230'; ctx.fillRect(p.x - s * 0.07, p.y - s * 0.5, s * 0.14, s * 0.5);
        poly([{ x: p.x - s * 0.55, y: p.y - s * 0.35 }, { x: p.x, y: p.y - s * 1.7 }, { x: p.x + s * 0.55, y: p.y - s * 0.35 }], h2 > 0.4 ? '#2f6138' : '#3a7040');
      }
    }
  }
}
function drawCloudsAndBirds() {
  for (const c of clouds) {
    let dz = c.z - S.z; if (dz < -400) c.z += 16000;
    const p = project(c.x, c.alt, c.z);
    if (p.dz < 60 || p.dz > 9000) continue;
    const w = c.s * p.f * 1.55, hgt = w * 0.30;
    ctx.fillStyle = 'rgba(255,250,242,0.88)';
    for (const [ox, oy, r] of [[-0.32, 0.08, 0.34], [0, -0.1, 0.46], [0.34, 0.06, 0.36], [0.05, 0.14, 0.4]]) {
      ctx.beginPath(); ctx.ellipse(p.x + ox * w, p.y + oy * hgt, r * w, r * hgt * 1.5, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(246,201,139,0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + hgt * 0.34, w * 0.46, hgt * 0.3, 0, 0, Math.PI); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(40,50,70,0.8)'; ctx.lineWidth = 2;
  for (const b of birds) {
    if (b.z - S.z < -200) b.z += 12000;
    const p = project(b.x + Math.sin(S.t * 0.6 + b.ph) * 30, b.alt + Math.sin(S.t + b.ph) * 12, b.z);
    if (p.dz < 80 || p.dz > 2600) continue;
    const flap = Math.sin(S.t * 9 + b.ph) * 5 * p.f, s = clamp(p.f * 7, 2, 14);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap); ctx.quadraticCurveTo(p.x - s * 0.4, p.y + 2, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.4, p.y + 2, p.x + s, p.y - flap); ctx.stroke();
  }
}
function drawRings() {
  const next = rings.find(r => r.state === 'wait');
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i], p = project(r.x, r.alt, r.z);
    if (p.dz < 12 || p.dz > 7000) continue;
    const rx = 95 * p.f, ry = 270 * 0.30 * p.f;
    const isNext = r === next;
    ctx.save();
    ctx.lineWidth = clamp(p.f * 7, 2, 15);
    ctx.strokeStyle = r.state === 'hit' ? 'rgba(120,230,160,0.55)' : r.state === 'miss' ? 'rgba(150,150,160,0.4)' : isNext ? '#ffcf4d' : 'rgba(255,190,80,0.75)';
    if (isNext) { ctx.shadowColor = '#ffbe3c'; ctx.shadowBlur = 26; }
    ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, 7); ctx.stroke();
    ctx.shadowBlur = 0;
    // pennants on the ring
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + S.t * 0.4;
      const px = p.x + Math.cos(a) * rx, py = p.y + Math.sin(a) * ry;
      ctx.fillStyle = k % 2 ? '#e4573d' : '#fff6e0';
      ctx.beginPath(); ctx.arc(px, py, clamp(p.f * 4.4, 1.4, 8), 0, 7); ctx.fill();
    }
    if (isNext && p.dz > 250) {
      ctx.fillStyle = '#fff6e0'; ctx.font = `700 ${clamp(p.f * 26, 13, 30)}px Georgia`;
      ctx.textAlign = 'center'; ctx.fillText(String(r.id), p.x, p.y - ry - 12);
    }
    ctx.restore();
  }
  // guide arrow toward the next ring (or the runway)
  if (S.mode === 'play') {
    const target = next || { x: 0, alt: 160, z: RUNWAY_Z };
    const p = project(target.x, target.alt, target.z);
    const ax = clamp(p.x, 90, W - 90), ay = clamp(p.y, 110, H - 190);
    if (Math.abs(p.x - W / 2) > 300 || Math.abs(p.y - H * 0.52) > 230) {
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(p.y - H * 0.52, p.x - W / 2));
      ctx.fillStyle = 'rgba(255,207,77,0.92)';
      ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-12, -11); ctx.lineTo(-5, 0); ctx.lineTo(-12, 11); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function drawTrail() {
  ctx.save();
  for (let i = 1; i < S.trail.length; i++) {
    const a = S.trail[i - 1], b = S.trail[i];
    for (const side of [-1, 1]) {
      const pa = project(a.x + side * 26, a.alt - 4, a.z), pb = project(b.x + side * 26, b.alt - 4, b.z);
      ctx.strokeStyle = `rgba(255,255,255,${0.05 + i / S.trail.length * 0.16})`;
      ctx.lineWidth = 1 + i / S.trail.length * 5;
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPlane() {
  const bob = Math.sin(S.t * 2.1) * 3 + S.gust * 2.4;
  const px = W / 2, py = H * 0.66 + bob - S.pitch * 26;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(S.roll * 0.62);
  const squish = 1 - Math.abs(S.roll) * 0.10;
  ctx.scale(squish, 1);
  // soft shadow of the airframe on the light
  ctx.fillStyle = 'rgba(20,30,50,0.18)';
  ctx.beginPath(); ctx.ellipse(6, 66, 235, 26, 0, 0, 7); ctx.fill();
  // main wing (slight dihedral, red tips, mail stripe)
  const wing = ctx.createLinearGradient(-260, 0, 260, 0);
  wing.addColorStop(0, '#b23a2e'); wing.addColorStop(0.16, '#e4573d'); wing.addColorStop(0.5, '#f2e3c2');
  wing.addColorStop(0.84, '#e4573d'); wing.addColorStop(1, '#b23a2e');
  poly([{ x: -262, y: -16 }, { x: -58, y: 2 }, { x: 58, y: 2 }, { x: 262, y: -16 }, { x: 252, y: 8 }, { x: 52, y: 26 }, { x: -52, y: 26 }, { x: -252, y: 8 }], wing);
  ctx.fillStyle = 'rgba(38,64,96,0.85)';
  ctx.fillRect(-196, -6, 74, 7); ctx.fillRect(122, -6, 74, 7);
  // ailerons deflect with roll
  ctx.fillStyle = '#c94a36';
  ctx.save(); ctx.translate(-238, 2); ctx.rotate(S.roll * 0.35); ctx.fillRect(-24, 0, 88, 10); ctx.restore();
  ctx.save(); ctx.translate(238, 2); ctx.rotate(S.roll * 0.35); ctx.fillRect(-64, 0, 88, 10); ctx.restore();
  // flaps
  if (S.flap) { ctx.fillStyle = '#a83c2c'; ctx.fillRect(-118, 22, 62, 13); ctx.fillRect(56, 22, 62, 13); }
  // tailplane + fin
  poly([{ x: -96, y: 58 }, { x: 96, y: 58 }, { x: 84, y: 76 }, { x: -84, y: 76 }], '#e4573d');
  poly([{ x: -7, y: 74 }, { x: 0, y: 6 }, { x: 15, y: 20 }, { x: 12, y: 74 }], '#264060');
  ctx.fillStyle = '#ffcf4d'; ctx.beginPath(); ctx.arc(3, 34, 7, 0, 7); ctx.fill();
  // fuselage, seen from behind and slightly above
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#c9b28a');
  body.addColorStop(0.5, '#f6ead0'); body.addColorStop(1, '#b89a6e');
  ctx.beginPath(); ctx.ellipse(0, 8, 47, 78, 0, 0, 7); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(90,64,40,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // mail stripe + registration
  ctx.fillStyle = '#264060'; ctx.fillRect(-47, 34, 94, 15);
  ctx.fillStyle = '#fff6e0'; ctx.font = '700 13px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('SKY COURIER · SC-19', 0, 46);
  // canopy with a pilot silhouette and dawn glint
  const glass = ctx.createLinearGradient(-30, -66, 30, -6);
  glass.addColorStop(0, '#bfe0f2'); glass.addColorStop(0.55, '#5d87a8'); glass.addColorStop(1, '#33506e');
  ctx.beginPath(); ctx.ellipse(0, -34, 31, 42, 0, 0, 7); ctx.fillStyle = glass; ctx.fill();
  ctx.fillStyle = 'rgba(24,32,48,0.85)';
  ctx.beginPath(); ctx.arc(0, -40, 13, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -16, 19, 15, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e4573d'; ctx.fillRect(-14, -54, 28, 7); // cap
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, -34, 25, Math.PI * 1.12, Math.PI * 1.52); ctx.stroke();
  // nose + propeller blur ahead of the canopy
  ctx.beginPath(); ctx.ellipse(0, -84, 20, 15, 0, 0, 7); ctx.fillStyle = '#8a6b48'; ctx.fill();
  ctx.save(); ctx.translate(0, -88); ctx.scale(1, 0.30);
  ctx.beginPath(); ctx.arc(0, 0, 92, 0, 7);
  ctx.fillStyle = `rgba(230,238,248,${0.10 + S.throttle * 0.10})`; ctx.fill();
  ctx.strokeStyle = 'rgba(240,246,252,0.35)'; ctx.lineWidth = 5; ctx.stroke();
  ctx.restore();
  // landing gear + spats
  ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-30, 62); ctx.lineTo(-52, 96); ctx.moveTo(30, 62); ctx.lineTo(52, 96); ctx.stroke();
  for (const gx of [-56, 56]) {
    ctx.beginPath(); ctx.ellipse(gx, 102, 13, 19, 0, 0, 7); ctx.fillStyle = '#22262d'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(gx, 102, 6, 9, 0, 0, 7); ctx.fillStyle = '#c9ccd2'; ctx.fill();
  }
  // navigation lights: red left, green right, white strobe
  const blink = (S.t * 1.4) % 1 < 0.08;
  for (const [lx, col] of [[-262, '#ff4040'], [262, '#35e065']]) {
    ctx.beginPath(); ctx.arc(lx, -6, 6, 0, 7); ctx.fillStyle = col; ctx.fill();
    ctx.beginPath(); ctx.arc(lx, -6, 13, 0, 7); ctx.fillStyle = col + '44'; ctx.fill();
  }
  if (blink) { ctx.beginPath(); ctx.arc(0, 84, 7, 0, 7); ctx.fillStyle = '#ffffff'; ctx.fill(); }
  ctx.restore();
  // particles (ring burst)
  for (const p of S.particles) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, 7);
    ctx.fillStyle = `hsla(${p.hue},95%,62%,${clamp(p.life, 0, 1)})`; ctx.fill();
  }
}

// ---------------- HUD ----------------
function panel(x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(10,24,42,0.62)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,160,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function tape(x, y, value, step, fmt, label, danger) {
  panel(x, y, 86, 252);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, 86, 252, 12); ctx.clip();
  ctx.font = '600 15px Georgia'; ctx.textAlign = 'center';
  const base = Math.round(value / step) * step;
  for (let i = -4; i <= 4; i++) {
    const v = base + i * step, yy = y + 126 - (v - value) / step * 30;
    ctx.fillStyle = danger && danger(v) ? '#ff7a66' : 'rgba(255,246,224,0.82)';
    ctx.fillText(fmt(v), x + 43, yy + 5);
    ctx.fillRect(x + 8, yy - 1, 12, 2); ctx.fillRect(x + 66, yy - 1, 12, 2);
  }
  ctx.restore();
  ctx.fillStyle = '#ffcf4d'; ctx.beginPath();
  ctx.moveTo(x + 86, y + 118); ctx.lineTo(x + 86, y + 134); ctx.lineTo(x + 74, y + 126); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff6e0'; ctx.font = '700 19px Georgia'; ctx.textAlign = 'center';
  ctx.fillText(fmt(Math.round(value)), x + 43, y + 278);
  ctx.font = '600 12px Georgia'; ctx.fillStyle = 'rgba(255,246,224,0.75)';
  ctx.fillText(label, x + 43, y + 296);
}
function gauge(cx, cy, r, frac, label, text, col = '#ffcf4d') {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.fillStyle = 'rgba(10,24,42,0.66)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,160,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(255,246,224,0.65)'; ctx.lineWidth = i % 5 ? 1.4 : 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3)); ctx.stroke();
  }
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.beginPath();
  ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13)); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.6, 0, 7); ctx.fillStyle = '#fff6e0'; ctx.fill();
  ctx.fillStyle = 'rgba(255,246,224,0.8)'; ctx.font = '600 11px Georgia'; ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = '#fff6e0'; ctx.font = '700 14px Georgia';
  ctx.fillText(text, cx, cy + r * 0.52 + 17);
}
function attitude(cx, cy, r) {
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
  ctx.translate(cx, cy); ctx.rotate(-S.roll * 0.85);
  const off = S.pitch * r * 0.55;
  ctx.fillStyle = '#6fa8cf'; ctx.fillRect(-r * 1.5, -r * 1.5 + off, r * 3, r * 1.5);
  ctx.fillStyle = '#8a6b48'; ctx.fillRect(-r * 1.5, off, r * 3, r * 1.5);
  ctx.fillStyle = '#fff6e0'; ctx.fillRect(-r * 1.5, off - 1.4, r * 3, 2.8);
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
  ctx.strokeStyle = 'rgba(255,220,160,0.55)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.strokeStyle = '#ffcf4d'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.62, cy); ctx.stroke();
}
function drawHUD() {
  if (S.mode === 'title') return;
  // compass tape
  panel(W / 2 - 230, 16, 460, 46);
  ctx.save(); ctx.beginPath(); ctx.roundRect(W / 2 - 230, 16, 460, 46, 12); ctx.clip();
  ctx.font = '700 17px Georgia'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const hdg = ((Math.round((S.heading + d) / 15) * 15) % 360 + 360) % 360;
    const x = W / 2 + ((hdg - S.heading + 540) % 360 - 180) * 3.4;
    if (x < W / 2 - 225 || x > W / 2 + 225) continue;
    const name = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[hdg];
    ctx.fillStyle = hdg === 90 ? '#ffcf4d' : 'rgba(255,246,224,0.85)';
    if (name) ctx.fillText(name, x, 46);
    else if (hdg % 30 === 0) ctx.fillText(String(hdg / 10).padStart(2, '0'), x, 46);
    else ctx.fillRect(x - 1, 30, 2, 10);
  }
  ctx.restore();
  ctx.fillStyle = '#ffcf4d'; ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 16); ctx.lineTo(W / 2 + 8, 16); ctx.lineTo(W / 2, 28); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff6e0'; ctx.font = '700 15px Georgia'; ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(S.heading)).padStart(3, '0')}°`, W / 2, 80);

  tape(22, 168, S.speed, 10, v => String(v), 'KNOTS', v => v < 55);
  tape(W - 108, 168, S.alt, 100, v => String(v), 'FEET AGL', v => v < 150);

  // score block
  panel(22, 16, 252, 92);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffcf4d'; ctx.font = '700 30px Georgia';
  ctx.fillText(S.score.toLocaleString('en-US'), 40, 56);
  ctx.fillStyle = '#fff6e0'; ctx.font = '600 15px Georgia';
  const mm = String(Math.floor(S.time / 60)), ss = String(Math.floor(S.time % 60)).padStart(2, '0');
  ctx.fillText(`Rings ${S.ringsHit}/10   Combo ×${Math.max(S.combo, 1)}   ${mm}:${ss}`, 40, 84);
  // route progress
  panel(W - 292, 16, 270, 92);
  ctx.fillStyle = '#fff6e0'; ctx.font = '600 14px Georgia'; ctx.textAlign = 'left';
  ctx.fillText(S.z < RUNWAY_Z - 1600 ? 'Next: golden ring' : 'Final approach — land her', W - 274, 42);
  ctx.fillStyle = 'rgba(255,246,224,0.25)'; ctx.fillRect(W - 274, 58, 234, 9);
  ctx.fillStyle = '#ffcf4d'; ctx.fillRect(W - 274, 58, 234 * clamp(S.z / RUNWAY_Z, 0, 1), 9);
  ctx.fillStyle = '#fff6e0'; ctx.font = '600 13px Georgia';
  ctx.fillText(`${Math.max(0, (RUNWAY_Z - S.z) / 1000).toFixed(1)} km to the strip${S.flap ? '   ·   FLAPS' : ''}`, W - 274, 92);

  attitude(W / 2 - 196, H - 74, 54);
  gauge(W / 2 - 66, H - 74, 54, S.throttle, 'THROTTLE', `${Math.round(S.throttle * 100)}%`);
  gauge(W / 2 + 66, H - 74, 54, (S.vsi + 2000) / 4000, 'VERT SPEED', `${S.vsi >= 0 ? '+' : ''}${Math.round(S.vsi / 10) * 10}`, S.vsi < -700 ? '#ff7a66' : '#8fe3a8');
  gauge(W / 2 + 196, H - 74, 54, S.speed / 150, 'AIRSPEED', `${Math.round(S.speed)} kt`, S.speed < 55 ? '#ff7a66' : '#ffcf4d');

  // warnings + centre message
  const ground = terrainFt(S.x, S.z);
  let warn = '';
  if (S.mode === 'play' && S.speed < 55) warn = '⚠ STALL — nose down, add power';
  else if (S.mode === 'play' && S.alt - ground < 130 && S.vsi < -150) warn = '⚠ TERRAIN — pull up';
  else if (S.mode === 'play' && S.z > RUNWAY_Z - 1700 && S.speed > 96) warn = '⚠ TOO FAST — throttle back, flaps (F)';
  if (warn && Math.floor(S.t * 2.4) % 2 === 0) {
    ctx.font = '700 25px Georgia'; ctx.textAlign = 'center';
    const wdt = ctx.measureText(warn).width + 44;
    panel(W / 2 - wdt / 2, 96, wdt, 44);
    ctx.fillStyle = '#ffb09a'; ctx.fillText(warn, W / 2, 126);
  } else if (S.msgT > 0 && S.msg) {
    ctx.font = '700 30px Georgia'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,24,42,0.55)';
    const wdt = ctx.measureText(S.msg).width + 48;
    ctx.beginPath(); ctx.roundRect(W / 2 - wdt / 2, 98, wdt, 50, 14); ctx.fill();
    ctx.fillStyle = '#ffe9b0'; ctx.fillText(S.msg, W / 2, 133);
  }
  if (S.mode === 'pause') centreCard('Paused', ['P to resume · R to restart the run']);
}
function centreCard(title, lines, foot = '') {
  ctx.fillStyle = 'rgba(8,18,34,0.45)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 330, H / 2 - 190, 660, 380, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffcf4d'; ctx.font = '700 52px Georgia';
  ctx.fillText(title, W / 2, H / 2 - 104);
  ctx.fillStyle = '#fff6e0'; ctx.font = '400 21px Georgia';
  lines.forEach((ln, i) => ctx.fillText(ln, W / 2, H / 2 - 44 + i * 34));
  if (foot) { ctx.fillStyle = '#ffd98a'; ctx.font = '700 22px Georgia'; ctx.fillText(foot, W / 2, H / 2 + 142); }
}
function drawTitle() {
  ctx.fillStyle = 'rgba(8,18,34,0.30)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 392, 64, 784, 300, 24);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a'; ctx.font = '600 19px Georgia';
  ctx.fillText('✉  THE DAWN MAIL RUN  ✉', W / 2, 112);
  ctx.fillStyle = '#fff6e0'; ctx.font = '700 74px Georgia';
  ctx.fillText('Sky Courier', W / 2, 186);
  ctx.font = 'italic 400 23px Georgia'; ctx.fillStyle = '#ffe9b0';
  ctx.fillText('Thread ten golden rings over the river valley, then land the mail.', W / 2, 228);
  ctx.font = '400 19px Georgia'; ctx.fillStyle = '#fff6e0';
  ctx.fillText('← → / A D bank      ↑ ↓ / W S climb & dive      Shift / Ctrl throttle', W / 2, 276);
  ctx.fillText('F flaps · P pause · M mute · or drag the mouse to steer', W / 2, 306);
  const pulse = 0.72 + Math.sin(S.t * 3.4) * 0.28;
  ctx.fillStyle = `rgba(255,207,77,${pulse})`; ctx.font = '700 27px Georgia';
  ctx.fillText('Press Enter or click to take off', W / 2, 348);
}
function drawDone() {
  const L = S.landed; if (!L) return;
  const lines = L.ok ? [
    `Rings threaded: ${S.ringsHit} of 10      Best combo: ×${Math.max(S.bestCombo, 1)}`,
    `Touchdown sink ${L.sink} ft/min · ${L.centre} m off centreline`,
    `Landing bonus +${L.bonus}      Time bonus +${L.timeBonus}`,
    `Final score: ${S.score.toLocaleString('en-US')}`,
  ] : [
    L.why || '',
    `Rings threaded: ${S.ringsHit} of 10`,
    `Score kept: ${S.score.toLocaleString('en-US')}`,
  ];
  centreCard(L.grade, lines, 'Press Enter to fly the run again');
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  update(SHOT ? dt * 0.25 : dt);
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake * 18, (Math.random() - 0.5) * S.shake * 14);
  drawSky();
  drawGround();
  drawRings();
  drawCloudsAndBirds();
  drawTrail();
  drawPlane();
  ctx.restore();
  drawHUD();
  if (S.mode === 'title') drawTitle();
  if (S.mode === 'done') drawDone();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
