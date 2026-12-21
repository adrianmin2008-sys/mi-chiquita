{
'use strict';
// ============================================================
//  Mi Princesa, Mi Chiquita — un juego para Pierina
// ============================================================
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
let W = 390, H = 844, DPR = 1, S = 1;
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ---------------- progreso guardado ----------------
const KEY = 'mpmc_v1';
let save = { done: [], found: [], intro: false };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) save = Object.assign(save, s); } catch (e) {}
const hot = window.claude && window.claude.hot;
if (hot && hot.data && hot.data.save) save = Object.assign(save, hot.data.save);
function store() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {}
}
if (hot && hot.snapshot) hot.snapshot(() => ({ save }));

// ---------------- fechas ----------------
const now = new Date();
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
const DAYS = Math.round((today - new Date(2023, 11, 15)) / 86400000);
const isAnniv = now.getMonth() === 11 && now.getDate() === 15;
const isBday = now.getMonth() === 1 && now.getDate() === 20;

// ---------------- audio ----------------
let ac = null, master = null, voiceBus = null, musicBus = null;
const buffers = {};
const VOICES = ['01_bienvenida', '02_filomeno_presenta', '03_acierto1', '04_acierto2', '05_acierto3', '06_acierto4',
  '07_falla1', '08_falla2', '10_esperando', '12_cap_voz', '13_cap_lo_que_te_rodea', '14_cap_empatia', '15_cap_ayudar',
  '16_cap_dedicacion', '18_cap_forma_de_amar', '19_raton_rescate', '20_reina_aparece', '21_reina_prueba', '21b_reina_final',
  '22_mensaje_final', '23_despedida_filomeno'];
let voiceNode = null, voiceEnd = 0;
function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  ac = new AC();
  master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
  musicBus = ac.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master);
  voiceBus = ac.createGain(); voiceBus.gain.value = 1.0; voiceBus.connect(master);
  // reverb sencilla
  const len = ac.sampleRate * 2.4, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const conv = ac.createConvolver(); conv.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.35;
  musicBus.connect(conv); conv.connect(wet); wet.connect(master);
  VOICES.forEach(n => fetch('audio/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => new Promise((ok, ko) => ac.decodeAudioData(b, ok, ko))).then(buf => { buffers[n] = buf; }).catch(() => {}));
  startWind();
}
function voice(name, onEnd) {
  if (!ac) { onEnd && onEnd(); return 0; }
  const play = () => {
    const b = buffers[name]; if (!b) { onEnd && onEnd(); return; }
    if (voiceNode) { try { voiceNode.stop(); } catch (e) {} }
    const s = ac.createBufferSource(); s.buffer = b; s.connect(voiceBus);
    duck(0.25, b.duration);
    s.onended = () => { if (voiceNode === s) voiceNode = null; onEnd && onEnd(); };
    s.start(); voiceNode = s; voiceEnd = performance.now() + b.duration * 1000;
  };
  if (buffers[name]) play(); else { let k = 0; const iv = setInterval(() => { if (buffers[name] || ++k > 40) { clearInterval(iv); play(); } }, 100); }
}
const talking = () => performance.now() < voiceEnd;
function duck(to, dur) {
  if (!musicBus) return; const t = ac.currentTime;
  musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(0.55 * to, t, 0.15);
  musicBus.gain.setTargetAtTime(0.55, t + dur, 0.5);
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function harp(m, when, vel = 0.5, dest) {
  if (!ac) return; when = when || ac.currentTime;
  const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
  o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = mtof(m); o2.frequency.value = mtof(m) * 2.003;
  f.type = 'lowpass'; f.frequency.value = 3200;
  const g2 = ac.createGain(); g2.gain.value = 0.25;
  o.connect(g); o2.connect(g2); g2.connect(g); g.connect(f); f.connect(dest || musicBus);
  g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(vel, when + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 2.6);
  o.start(when); o2.start(when); o.stop(when + 2.7); o2.stop(when + 2.7);
}
function thud(when) {
  if (!ac) return; when = when || ac.currentTime;
  const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(140, when); o.frequency.exponentialRampToValueAtTime(50, when + 0.25);
  g.gain.setValueAtTime(0.35, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.3);
  o.connect(g); g.connect(musicBus); o.start(when); o.stop(when + 0.32);
}
let noiseBuf = null;
function noise() {
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(); s.buffer = noiseBuf; return s;
}
function drum(when, v = 0.5) {
  const n = noise(), f = ac.createBiquadFilter(), g = ac.createGain();
  f.type = 'bandpass'; f.frequency.value = 180; f.Q.value = 1.2;
  g.gain.setValueAtTime(v, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.35);
  n.connect(f); f.connect(g); g.connect(musicBus); n.start(when); n.stop(when + 0.4);
  const o = ac.createOscillator(), g2 = ac.createGain(); o.frequency.setValueAtTime(110, when); o.frequency.exponentialRampToValueAtTime(55, when + 0.2);
  g2.gain.setValueAtTime(v * 0.9, when); g2.gain.exponentialRampToValueAtTime(0.0001, when + 0.3);
  o.connect(g2); g2.connect(musicBus); o.start(when); o.stop(when + 0.32);
}
// viento (el reino en silencio)
let windGain = null;
function startWind() {
  const n = noise(); n.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 260; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
  windGain = ac.createGain(); windGain.gain.value = 0.0; n.connect(f); f.connect(windGain); windGain.connect(master); n.start();
  windGain.gain.setTargetAtTime(0.06, ac.currentTime, 1.5);
}
function setWind(v) { if (windGain) windGain.gain.setTargetAtTime(v, ac.currentTime, 1.2); }
// gaita (drone)
let drone = null;
function setDrone(v) {
  if (!ac) return;
  if (!drone) {
    drone = ac.createGain(); drone.gain.value = 0; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    [50, 57, 62].forEach((m, i) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m) * (1 + i * 0.0015); const g = ac.createGain(); g.gain.value = [0.5, 0.35, 0.18][i]; o.connect(g); g.connect(f); o.start(); });
    f.connect(drone); drone.connect(musicBus);
  }
  drone.gain.setTargetAtTime(v * 0.09, ac.currentTime, 1.0);
}
// arpegio de fondo (cuando la música ya volvió)
let arpOn = false, arpNext = 0, arpStep = 0;
const ARP = [[62, 66, 69, 74, 69, 66], [55, 62, 67, 71, 67, 62], [57, 64, 69, 73, 69, 64], [59, 62, 66, 71, 66, 62]];
function arpTick() {
  if (!ac || !arpOn) return;
  while (arpNext < ac.currentTime + 0.3) {
    const bar = Math.floor(arpStep / 6) % 4, n = ARP[bar][arpStep % 6];
    harp(n, arpNext, 0.16);
    if (arpStep % 6 === 0) harp(n - 12, arpNext, 0.14);
    arpNext += 0.32; arpStep++;
  }
}
function setArp(on) { if (!ac) return; if (on && !arpOn) { arpNext = ac.currentTime + 0.1; } arpOn = on; }

// ---------------- recursos gráficos ----------------
let tartan = null;
function makeTartan() {
  const c = document.createElement('canvas'); c.width = c.height = 48; const t = c.getContext('2d');
  t.fillStyle = '#5a1526'; t.fillRect(0, 0, 48, 48);
  t.globalAlpha = 0.85; t.fillStyle = '#121b44'; t.fillRect(0, 14, 48, 12); t.fillRect(14, 0, 12, 48);
  t.globalAlpha = 0.9; t.fillStyle = '#d9b25e'; t.fillRect(0, 34, 48, 2); t.fillRect(34, 0, 2, 48);
  t.globalAlpha = 0.5; t.fillStyle = '#0a0f2a'; t.fillRect(0, 19, 48, 2); t.fillRect(19, 0, 2, 48);
  t.globalAlpha = 0.12; t.fillStyle = '#fff'; for (let i = 0; i < 48; i += 2) t.fillRect(i, 0, 1, 48);
  tartan = ctx.createPattern(c, 'repeat');
}
let bgColor = null, bgGray = null, nightBg = null;
function seeded(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function paintHighlands(c, w, h, night) {
  const r = seeded(7);
  const sky = c.createLinearGradient(0, 0, 0, h * 0.6);
  if (night) { sky.addColorStop(0, '#060a22'); sky.addColorStop(1, '#1f2a5a'); }
  else { sky.addColorStop(0, '#2a3566'); sky.addColorStop(0.55, '#8a6d96'); sky.addColorStop(1, '#f0b68a'); }
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,250,235,${night ? r() * 0.9 : r() * 0.5})`; c.beginPath(); c.arc(r() * w, r() * h * (night ? 0.5 : 0.28), r() * 1.4 + 0.3, 0, TAU); c.fill(); }
  // luna o sol bajo
  const mx = w * 0.78, my = h * (night ? 0.12 : 0.36), mr = w * 0.07;
  const gl = c.createRadialGradient(mx, my, 0, mx, my, mr * 5); gl.addColorStop(0, night ? 'rgba(255,248,220,.35)' : 'rgba(255,220,160,.6)'); gl.addColorStop(1, 'rgba(255,220,160,0)');
  c.fillStyle = gl; c.fillRect(0, 0, w, h);
  c.fillStyle = night ? '#fff6dc' : '#ffe2b0'; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill();
  // montañas lejanas
  const ridge = (y0, amp, col, seed) => {
    const rr = seeded(seed); c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
    let y = y0; for (let x = 0; x <= w + 20; x += w / 14) { y = y0 + (rr() - 0.5) * amp; c.lineTo(x, y); }
    c.lineTo(w, h); c.closePath(); c.fill();
  };
  ridge(h * 0.40, h * 0.10, night ? '#1a2350' : '#5a5f8f', 3);
  ridge(h * 0.45, h * 0.08, night ? '#151c42' : '#4a4f78', 11);
  // lago
  const lk = c.createLinearGradient(0, h * 0.47, 0, h * 0.56); lk.addColorStop(0, night ? '#2b3770' : '#c99a92'); lk.addColorStop(1, night ? '#101633' : '#3b4570');
  c.fillStyle = lk; c.fillRect(0, h * 0.47, w, h * 0.09);
  c.fillStyle = night ? 'rgba(255,246,220,.25)' : 'rgba(255,226,176,.5)';
  for (let i = 0; i < 10; i++) c.fillRect(mx - mr + r() * mr * 2 - 20 * i * 0.3, h * 0.48 + i * 7, mr * (1.6 - i * 0.12), 2);
  // colina con castillo
  c.fillStyle = night ? '#18203a' : '#33442f'; c.beginPath(); c.moveTo(0, h * 0.55);
  c.bezierCurveTo(w * 0.2, h * 0.47, w * 0.42, h * 0.46, w * 0.62, h * 0.52); c.lineTo(w, h * 0.56); c.lineTo(w, h); c.lineTo(0, h); c.fill();
  // castillo
  const cx0 = w * 0.18, cy0 = h * 0.485, u = w / 390;
  c.fillStyle = night ? '#0e1330' : '#2a2a3a';
  const tower = (x, y, tw, th) => { c.fillRect(x, y - th, tw, th); for (let k = 0; k < tw; k += tw / 4) c.fillRect(x + k, y - th - 5 * u, tw / 8, 5 * u); };
  tower(cx0, cy0, 26 * u, 70 * u); tower(cx0 + 26 * u, cy0, 60 * u, 42 * u); tower(cx0 + 86 * u, cy0, 22 * u, 58 * u);
  c.beginPath(); c.moveTo(cx0 - 3 * u, cy0 - 70 * u); c.lineTo(cx0 + 13 * u, cy0 - 96 * u); c.lineTo(cx0 + 29 * u, cy0 - 70 * u); c.fill();
  c.fillStyle = '#ffcf6e';
  [[8, 52], [8, 34], [40, 28], [62, 28], [94, 40]].forEach(([x, y]) => c.fillRect(cx0 + x * u, cy0 - y * u, 5 * u, 8 * u));
  // piedras antiguas
  c.fillStyle = night ? '#2a304d' : '#6d6e7a';
  [[0.70, 22, 46], [0.77, 18, 38], [0.84, 24, 52], [0.91, 18, 40]].forEach(([fx, sw, sh]) => {
    const x = w * fx, y = h * 0.545; c.beginPath(); c.moveTo(x - sw * u / 2, y); c.lineTo(x - sw * u / 2 + 3 * u, y - sh * u);
    c.quadraticCurveTo(x, y - sh * u - 8 * u, x + sw * u / 2 - 3 * u, y - sh * u); c.lineTo(x + sw * u / 2, y); c.fill();
  });
  // colinas cercanas con brezo
  const g1 = c.createLinearGradient(0, h * 0.6, 0, h); g1.addColorStop(0, night ? '#1c2a26' : '#3f5a35'); g1.addColorStop(1, night ? '#0c1410' : '#1e2c1a');
  c.fillStyle = g1; c.beginPath(); c.moveTo(0, h * 0.66); c.bezierCurveTo(w * 0.3, h * 0.58, w * 0.65, h * 0.64, w, h * 0.6); c.lineTo(w, h); c.lineTo(0, h); c.fill();
  for (let i = 0; i < 520; i++) {
    const y = h * 0.6 + Math.pow(r(), 0.7) * h * 0.4, x = r() * w, k = (y - h * 0.6) / (h * 0.4), pr = r();
    c.fillStyle = pr < 0.6 ? `rgba(${150 + r() * 50},${80 + r() * 40},${160 + r() * 40},${0.35 + k * 0.4})` : `rgba(${70 + r() * 40},${110 + r() * 40},70,${0.3 + k * 0.3})`;
    c.beginPath(); c.ellipse(x, y, (0.8 + k * 2.6) * u, (0.6 + k * 1.6) * u, 0, 0, TAU); c.fill();
  }
}
function buildBackgrounds() {
  const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); return c; };
  bgColor = mk(); const a = bgColor.getContext('2d'); a.scale(DPR, DPR); paintHighlands(a, W, H, false);
  nightBg = mk(); const n = nightBg.getContext('2d'); n.scale(DPR, DPR); paintHighlands(n, W, H, true);
  bgGray = mk(); const g = bgGray.getContext('2d'); g.drawImage(bgColor, 0, 0);
  const id = g.getImageData(0, 0, bgGray.width, bgGray.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * 0.78 + 18; d[i] = l * 0.95; d[i + 1] = l * 0.97; d[i + 2] = l * 1.06; }
  g.putImageData(id, 0, 0);
}
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  W = window.innerWidth; H = window.innerHeight; S = Math.min(W / 390, H / 844);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  makeTartan(); buildBackgrounds();
}
window.addEventListener('resize', resize);

// ---------------- personajes ----------------
function blinkAmt(t, seed) { const p = (t + seed) % 4.3; return p < 0.13 ? Math.sin(p / 0.13 * Math.PI) : 0; }
function drawPierina(x, y, s, t, sing, gray) {
  const c = ctx; c.save(); c.translate(x, y); c.scale(s, s);
  const br = Math.sin(t * 2) * 1.2, sway = Math.sin(t * 1.3) * 2;
  // cabello atrás
  c.fillStyle = gray ? '#6d625c' : '#5f371d';
  c.beginPath(); c.moveTo(-50, -372); c.bezierCurveTo(-92, -330, -96 + sway, -230, -84 + sway, -150);
  c.quadraticCurveTo(0, -128, 84 + sway, -150); c.bezierCurveTo(96 + sway, -230, 92, -330, 50, -372);
  c.quadraticCurveTo(0, -405, -50, -372); c.fill();
  c.strokeStyle = gray ? 'rgba(160,150,140,.5)' : 'rgba(190,130,80,.55)'; c.lineWidth = 3; c.lineCap = 'round';
  [-70, -52, 52, 70].forEach(dx => { c.beginPath(); c.moveTo(dx * 0.8, -320); c.quadraticCurveTo(dx * 1.2 + sway, -240, dx + sway, -160); c.stroke(); });
  // falda
  const sk = c.createLinearGradient(0, -230, 0, 0); sk.addColorStop(0, '#16224f'); sk.addColorStop(1, '#0a1230');
  c.fillStyle = sk; c.beginPath(); c.moveTo(-36, -232); c.bezierCurveTo(-80, -170, -140, -70, -150, 0); c.lineTo(150, 0); c.bezierCurveTo(140, -70, 80, -170, 36, -232); c.fill();
  c.strokeStyle = 'rgba(70,90,160,.45)'; c.lineWidth = 3;
  [-90, -40, 10, 60, 105].forEach(dx => { c.beginPath(); c.moveTo(dx * 0.25, -220); c.quadraticCurveTo(dx * 0.8, -110, dx * 1.15, -4); c.stroke(); });
  c.strokeStyle = '#d9b25e'; c.lineWidth = 4; c.beginPath(); c.moveTo(-150, -3); c.quadraticCurveTo(0, 8, 150, -3); c.stroke();
  // corpiño con lazo dorado
  c.fillStyle = '#121c46'; c.beginPath(); c.moveTo(-40, -300 + br); c.lineTo(40, -300 + br); c.lineTo(30, -228); c.lineTo(-30, -228); c.closePath(); c.fill();
  c.strokeStyle = '#e6c372'; c.lineWidth = 1.6; c.beginPath();
  for (let i = 0; i < 6; i++) { const yy = -292 + i * 11; c.moveTo(-9, yy); c.lineTo(9, yy + 5.5); c.moveTo(9, yy); c.lineTo(-9, yy + 5.5); } c.stroke();
  c.fillStyle = '#efe4cf'; c.fillRect(-30, -303 + br, 60, 6);
  // chal de tartán (arisaid)
  c.save(); c.fillStyle = tartan || '#6e1b2d';
  c.beginPath(); c.moveTo(-34, -306 + br); c.bezierCurveTo(-70, -300, -82, -250, -70, -196); c.lineTo(-48, -210); c.bezierCurveTo(-52, -250, -40, -276, -20, -284); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(34, -306 + br); c.bezierCurveTo(70, -300, 82, -250, 74, -190); c.lineTo(52, -206); c.bezierCurveTo(52, -250, 40, -276, 20, -284); c.closePath(); c.fill();
  c.restore();
  ctx.fillStyle = '#d9b25e'; ctx.beginPath(); ctx.arc(-36, -296 + br, 5, 0, TAU); ctx.fill();
  // brazos y manos juntas
  c.strokeStyle = '#121c46'; c.lineWidth = 16; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-50, -290); c.quadraticCurveTo(-62, -250, -22, -238); c.stroke();
  c.beginPath(); c.moveTo(50, -290); c.quadraticCurveTo(62, -250, 22, -238); c.stroke();
  c.fillStyle = '#efe4cf'; c.beginPath(); c.arc(-20, -238, 7, 0, TAU); c.arc(20, -238, 7, 0, TAU); c.fill();
  c.fillStyle = '#f2c9ab'; c.beginPath(); c.ellipse(0, -238, 17, 10, 0, 0, TAU); c.fill();
  c.fillStyle = '#6e1b2d'; for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(-8 + i * 5.5, -244, 2, 2.6, 0, 0, TAU); c.fill(); }
  // cuello y collar 15·12·23
  c.fillStyle = '#efc4a6'; c.fillRect(-12, -300, 24, 22);
  c.strokeStyle = '#e6c372'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, -305, 16, 0.25 * Math.PI, 0.75 * Math.PI); c.stroke();
  const pg = Math.sin(t * 3) * 0.3 + 0.7;
  c.fillStyle = `rgba(255,226,140,${0.35 * pg})`; c.beginPath(); c.arc(0, -290, 9, 0, TAU); c.fill();
  c.fillStyle = '#f0cf74'; c.beginPath(); c.arc(0, -290, 4.5, 0, TAU); c.fill();
  // cara
  const fg = c.createRadialGradient(-10, -345, 5, 0, -335, 55); fg.addColorStop(0, '#fbe0c9'); fg.addColorStop(1, '#efc3a4');
  c.fillStyle = fg; c.beginPath(); c.moveTo(-43, -350); c.bezierCurveTo(-44, -395, 44, -395, 43, -350);
  c.bezierCurveTo(42, -318, 26, -292, 0, -287); c.bezierCurveTo(-26, -292, -42, -318, -43, -350); c.fill();
  c.fillStyle = 'rgba(230,130,130,.22)'; c.beginPath(); c.ellipse(-26, -323, 7, 4, 0, 0, TAU); c.ellipse(26, -323, 7, 4, 0, 0, TAU); c.fill();
  const bl = blinkAmt(t, 0.7);
  [-17, 17].forEach(ex => {
    const sg = ex > 0 ? 1 : -1;
    c.save(); c.translate(ex, -340); c.scale(1, 1 - bl * 0.92);
    c.beginPath(); c.moveTo(-11 * sg, 1); c.bezierCurveTo(-6 * sg, -7, 6 * sg, -8, 11 * sg, -2); c.bezierCurveTo(6 * sg, 5, -5 * sg, 6, -11 * sg, 1); c.closePath();
    c.fillStyle = '#fbf6f0'; c.fill(); c.save(); c.clip();
    const ir = c.createRadialGradient(0, -1, 0.5, 0, -1, 7); ir.addColorStop(0, '#e1ae72'); ir.addColorStop(0.6, '#b07a42'); ir.addColorStop(1, '#6e4520');
    c.fillStyle = ir; c.beginPath(); c.arc(0.5 * sg, -0.5, 6.4, 0, TAU); c.fill();
    c.fillStyle = '#20110a'; c.beginPath(); c.arc(0.5 * sg, -0.3, 2.9, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(2.4, -3, 1.6, 0, TAU); c.fill();
    c.fillStyle = 'rgba(60,30,10,.18)'; c.fillRect(-12, -9, 24, 4);
    c.restore();
    c.strokeStyle = '#24130a'; c.lineWidth = 2.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-11.5 * sg, 1); c.bezierCurveTo(-6 * sg, -7.5, 6 * sg, -8.5, 12 * sg, -2.5); c.stroke();
    c.lineWidth = 1.3; for (let k = 0; k < 3; k++) { const px = (4 + k * 3) * sg, py = -6.5 + k * 1.6; c.beginPath(); c.moveTo(px, py); c.lineTo(px + 2.6 * sg, py - 3); c.stroke(); }
    c.restore();
    c.strokeStyle = 'rgba(150,90,60,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(ex - 9, -335); c.quadraticCurveTo(ex, -332, ex + 9, -335); c.stroke();
    c.strokeStyle = '#5a321a'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(ex - 10 * sg, -357); c.quadraticCurveTo(ex + 1 * sg, -362, ex + 11 * sg, -353); c.stroke();
  });
  c.strokeStyle = '#d59a82'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(-2, -324); c.quadraticCurveTo(1, -319, 4, -322); c.stroke();
  if (sing > 0.05) { c.fillStyle = '#9c2f45'; c.beginPath(); c.ellipse(0, -309, 6 + sing * 2, 4 + sing * 5, 0, 0, TAU); c.fill(); }
  else { c.fillStyle = '#c25a6c'; c.beginPath(); c.moveTo(-10, -311); c.quadraticCurveTo(-4, -315, 0, -313); c.quadraticCurveTo(4, -315, 10, -311); c.quadraticCurveTo(0, -302, -10, -311); c.fill();
    c.strokeStyle = '#8e3446'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-10, -311); c.quadraticCurveTo(0, -308, 10, -311); c.stroke(); }
  // flequillo y mechones que enmarcan la cara
  const hc = gray ? '#776c65' : '#6b3f22';
  c.fillStyle = hc;
  c.beginPath(); c.moveTo(-46, -338); c.bezierCurveTo(-50, -396, 30, -410, 48, -360);
  c.bezierCurveTo(50, -345, 48, -335, 46, -322); c.bezierCurveTo(38, -352, 22, -368, 2, -370);
  c.bezierCurveTo(-18, -366, -34, -352, -40, -330); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(-44, -350); c.bezierCurveTo(-58, -300, -52 + sway * 0.5, -250, -60 + sway, -205);
  c.lineTo(-44 + sway, -210); c.bezierCurveTo(-40, -260, -38, -300, -36, -335); c.fill();
  c.beginPath(); c.moveTo(44, -350); c.bezierCurveTo(58, -300, 52 + sway * 0.5, -250, 60 + sway, -205);
  c.lineTo(44 + sway, -210); c.bezierCurveTo(40, -260, 38, -300, 36, -335); c.fill();
  c.strokeStyle = gray ? 'rgba(170,160,150,.5)' : 'rgba(205,145,92,.65)'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(-30, -380); c.quadraticCurveTo(6, -398, 38, -366); c.stroke();
  c.beginPath(); c.moveTo(-50, -300); c.quadraticCurveTo(-52, -260, -54 + sway, -215); c.stroke();
  c.beginPath(); c.moveTo(50, -300); c.quadraticCurveTo(52, -260, 54 + sway, -215); c.stroke();
  // diadema
  c.strokeStyle = '#e6c372'; c.lineWidth = 2.4; c.beginPath(); c.ellipse(0, -384, 40, 10, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
  c.fillStyle = '#e6c372'; c.beginPath(); c.moveTo(-6, -392); c.lineTo(0, -404); c.lineTo(6, -392); c.fill();
  c.fillStyle = '#6e1b2d'; c.beginPath(); c.arc(0, -391, 2.6, 0, TAU); c.fill();
  c.restore();
}
function drawFrog(x, y, s, t, talk) {
  const c = ctx; c.save(); c.translate(x, y); c.scale(s, s);
  const hop = 0, puff = talk ? (Math.sin(t * 22) * 0.5 + 0.5) : 0;
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 2, 62, 10, 0, 0, TAU); c.fill();
  c.fillStyle = '#3d7d2e'; c.beginPath(); c.ellipse(-44, -8, 26, 12, 0, 0, TAU); c.ellipse(44, -8, 26, 12, 0, 0, TAU); c.fill();
  const bg = c.createRadialGradient(-10, -60, 5, 0, -40, 70); bg.addColorStop(0, '#78c25a'); bg.addColorStop(1, '#3f8a30');
  c.fillStyle = bg; c.beginPath(); c.ellipse(0, -40 + hop, 58, 40, 0, 0, TAU); c.fill();
  c.fillStyle = '#d6ec9f'; c.beginPath(); c.ellipse(0, -26, 36 + puff * 6, 22 + puff * 8, 0, 0, TAU); c.fill();
  c.fillStyle = '#4f9c3c'; c.beginPath(); c.ellipse(-22, -6, 12, 9, 0, 0, TAU); c.ellipse(22, -6, 12, 9, 0, 0, TAU); c.fill();
  const bl = blinkAmt(t, 2.1);
  [-26, 26].forEach(ex => {
    c.fillStyle = '#4f9c3c'; c.beginPath(); c.arc(ex, -74, 21, 0, TAU); c.fill();
    c.save(); c.translate(ex, -75); c.scale(1, 1 - bl * 0.9);
    c.fillStyle = '#fffbe6'; c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill();
    c.fillStyle = '#1a1a1a'; c.beginPath(); c.ellipse(1, 1, 7, 8, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(4, -3, 2.6, 0, TAU); c.fill(); c.restore();
  });
  c.fillStyle = 'rgba(240,140,140,.5)'; c.beginPath(); c.ellipse(-40, -44, 8, 5, 0, 0, TAU); c.ellipse(40, -44, 8, 5, 0, 0, TAU); c.fill();
  c.strokeStyle = '#1d4416'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-30, -48); c.quadraticCurveTo(0, -30 + (talk ? 6 * puff : 0), 30, -48); c.stroke();
  c.fillStyle = '#2f6b22'; [[-34, -60, 4], [36, -58, 5], [8, -66, 3]].forEach(([a, b, r]) => { c.beginPath(); c.arc(a, b, r, 0, TAU); c.fill(); });
  // gorrito de tartán
  c.fillStyle = tartan || '#6e1b2d'; c.beginPath(); c.ellipse(0, -96, 24, 8, -0.1, 0, TAU); c.fill();
  c.fillStyle = '#6e1b2d'; c.beginPath(); c.arc(4, -104, 5, 0, TAU); c.fill();
  c.restore();
}
function drawReina(x, y, s, t, a) {
  const c = ctx; c.save(); c.globalAlpha = a; c.translate(x, y + Math.sin(t * 1.2) * 6); c.scale(s, s);
  const glow = c.createRadialGradient(0, -260, 10, 0, -260, 300); glow.addColorStop(0, 'rgba(190,200,255,.35)'); glow.addColorStop(1, 'rgba(190,200,255,0)');
  c.fillStyle = glow; c.fillRect(-300, -560, 600, 600);
  // cuello alto de hielo (abanico)
  for (let i = -5; i <= 5; i++) { const ang = -Math.PI / 2 + i * 0.2, L = 120 - Math.abs(i) * 8;
    c.fillStyle = `rgba(220,235,255,${0.35 + (5 - Math.abs(i)) * 0.06})`; c.beginPath(); c.moveTo(0, -300);
    c.lineTo(Math.cos(ang - 0.08) * L, -300 + Math.sin(ang - 0.08) * L); c.lineTo(Math.cos(ang) * (L + 18), -300 + Math.sin(ang) * (L + 18)); c.lineTo(Math.cos(ang + 0.08) * L, -300 + Math.sin(ang + 0.08) * L); c.fill(); }
  // cabello plateado
  c.fillStyle = '#a9a9cc'; c.beginPath(); c.moveTo(-36, -390); c.bezierCurveTo(-74, -340, -70, -250, -84 + Math.sin(t) * 4, -150);
  c.lineTo(84 + Math.sin(t + 1) * 4, -150); c.bezierCurveTo(70, -250, 74, -340, 36, -390); c.quadraticCurveTo(0, -414, -36, -390); c.fill();
  c.strokeStyle = 'rgba(240,240,255,.5)'; c.lineWidth = 2; [-60, -40, 40, 60].forEach(dx => { c.beginPath(); c.moveTo(dx * 0.6, -360); c.quadraticCurveTo(dx * 1.2, -260, dx * 1.3, -160); c.stroke(); });
  // vestido
  const g = c.createLinearGradient(0, -300, 0, 0); g.addColorStop(0, '#9b93cf'); g.addColorStop(1, 'rgba(120,110,190,.15)');
  c.fillStyle = g; c.beginPath(); c.moveTo(-30, -250); c.bezierCurveTo(-80, -170, -160, -80, -175 + Math.sin(t * 2) * 8, 0); c.lineTo(175 + Math.sin(t * 2 + 1) * 8, 0); c.bezierCurveTo(160, -80, 80, -170, 30, -250); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 2; [-90, -35, 20, 75].forEach(dx => { c.beginPath(); c.moveTo(dx * 0.25, -240); c.quadraticCurveTo(dx * 0.9, -130, dx * 1.7, -4); c.stroke(); });
  c.fillStyle = '#7f76b8'; c.beginPath(); c.moveTo(-40, -305); c.quadraticCurveTo(0, -296, 40, -305); c.lineTo(22, -246); c.quadraticCurveTo(0, -236, -22, -246); c.closePath(); c.fill();
  c.strokeStyle = '#d8e6ff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-30, -300); c.quadraticCurveTo(0, -270, 30, -300); c.stroke();
  // brazo izquierdo caído
  c.strokeStyle = '#8c84c2'; c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); c.moveTo(-40, -298); c.quadraticCurveTo(-62, -250, -54, -200); c.stroke();
  c.fillStyle = '#ece6f3'; c.beginPath(); c.arc(-54, -196, 6, 0, TAU); c.fill();
  // cuello y cara
  c.fillStyle = '#e4ddef'; c.fillRect(-9, -318, 18, 18);
  c.fillStyle = '#efe9f6'; c.beginPath(); c.moveTo(-32, -360); c.bezierCurveTo(-33, -398, 33, -398, 32, -360);
  c.bezierCurveTo(31, -334, 18, -314, 0, -311); c.bezierCurveTo(-18, -314, -31, -334, -32, -360); c.fill();
  c.strokeStyle = '#5f5880'; c.lineWidth = 2; [-13, 13].forEach(ex => { c.beginPath(); c.arc(ex, -357, 7, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    for (let k = 0; k < 3; k++) { const aa = (0.3 + k * 0.2) * Math.PI; c.beginPath(); c.moveTo(ex + Math.cos(aa) * 7, -357 + Math.sin(aa) * 7); c.lineTo(ex + Math.cos(aa) * 10, -357 + Math.sin(aa) * 10); c.stroke(); } });
  c.fillStyle = '#9a7fb0'; c.beginPath(); c.ellipse(0, -330, 6, 2.6, 0, 0, TAU); c.fill();
  // mano con el dedo en los labios: "shhh"
  c.strokeStyle = '#8c84c2'; c.lineWidth = 13; c.beginPath(); c.moveTo(40, -298); c.quadraticCurveTo(48, -280, 14, -312); c.stroke();
  c.fillStyle = '#ece6f3'; c.beginPath(); c.ellipse(8, -318, 7, 8, 0, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(3, -332, 2.8, 10, -0.15, 0, TAU); c.fill();
  // flequillo plateado y corona de hielo
  c.fillStyle = '#b8b8d8'; c.beginPath(); c.moveTo(-33, -362); c.bezierCurveTo(-36, -404, 36, -404, 33, -362); c.bezierCurveTo(20, -385, -20, -385, -33, -362); c.fill();
  c.fillStyle = '#eef6ff'; c.beginPath(); c.moveTo(-30, -390);
  [[-24, -414], [-18, -394], [-10, -428], [-4, -396], [0, -442], [4, -396], [10, -428], [18, -394], [24, -414], [30, -390]].forEach(([px, py]) => c.lineTo(px, py)); c.fill();
  c.fillStyle = '#9fd0ff'; c.beginPath(); c.arc(0, -402, 3, 0, TAU); c.fill();
  c.restore();
}

// ---------------- partículas ----------------
let parts = [];
function burst(x, y, n, col, sp = 140, life = 1.0, size = 3) {
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(sp * 0.3, sp); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life, max: life, col, size: rnd(size * 0.5, size * 1.4), star: Math.random() < 0.4 }); }
}
function drawParts(dt) {
  parts = parts.filter(p => (p.life -= dt) > 0);
  for (const p of parts) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.vx *= 0.98;
    const a = p.life / p.max; ctx.globalAlpha = a; ctx.fillStyle = p.col;
    if (p.star) star(p.x, p.y, p.size * 1.8 * S); else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * S, 0, TAU); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}
function star(x, y, r) {
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
}
// niebla y luciérnagas
const motes = Array.from({ length: 40 }, () => ({ x: Math.random(), y: 0.55 + Math.random() * 0.45, ph: Math.random() * TAU, sp: rnd(0.2, 0.6) }));
function drawAtmos(t, warm) {
  for (let i = 0; i < 3; i++) {
    const y = H * (0.5 + i * 0.09), x = ((t * (8 + i * 5) + i * 300) % (W + 600)) - 300;
    const g = ctx.createRadialGradient(x, y, 10, x, y, W * 0.7); g.addColorStop(0, 'rgba(235,235,245,.16)'); g.addColorStop(1, 'rgba(235,235,245,0)');
    ctx.fillStyle = g; ctx.fillRect(0, y - H * 0.2, W, H * 0.4);
  }
  for (const m of motes) {
    const x = (m.x * W + Math.sin(t * m.sp + m.ph) * 20), y = m.y * H + Math.cos(t * m.sp * 1.3 + m.ph) * 14;
    const a = (Math.sin(t * 2 + m.ph) * 0.5 + 0.5) * warm;
    ctx.fillStyle = `rgba(255,224,140,${a * 0.8})`; ctx.beginPath(); ctx.arc(x, y, 2 * S, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,224,140,${a * 0.15})`; ctx.beginPath(); ctx.arc(x, y, 7 * S, 0, TAU); ctx.fill();
  }
}
function drawBg(sat, night) {
  if (night) { ctx.drawImage(nightBg, 0, 0, W, H); return; }
  ctx.drawImage(bgGray, 0, 0, W, H);
  if (sat > 0) { ctx.globalAlpha = sat; ctx.drawImage(bgColor, 0, 0, W, H); ctx.globalAlpha = 1; }
}
function hortensia(x, y, s, t, found) {
  const c = ctx; c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#2f5a2a'; [[-14, 6], [14, 8], [0, 12]].forEach(([a, b]) => { c.beginPath(); c.ellipse(a, b, 16, 8, a * 0.05, 0, TAU); c.fill(); });
  const r = seeded(5);
  for (let i = 0; i < 46; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 20; const px = Math.cos(a) * d, py = Math.sin(a) * d * 0.8 - 8;
    const hue = r() < 0.5 ? '#6f8ee0' : (r() < 0.6 ? '#9a7ad6' : '#c7a6ea');
    c.fillStyle = hue; c.beginPath(); for (let k = 0; k < 4; k++) { const aa = k * Math.PI / 2 + 0.4; c.ellipse(px + Math.cos(aa) * 2.4, py + Math.sin(aa) * 2.4, 2.6, 1.8, aa, 0, TAU); } c.fill();
  }
  if (!found) { c.fillStyle = `rgba(255,236,170,${(Math.sin(t * 3) * 0.5 + 0.5) * 0.9})`; star(18, -26, 5); }
  c.restore();
}

// ---------------- tipografía ----------------
const F = {
  title: (px) => `700 ${px}px "Playfair Display",Georgia,serif`,
  titleI: (px) => `italic 500 ${px}px "Playfair Display",Georgia,serif`,
  sc: (px) => `400 ${px}px "Playfair Display SC",Georgia,serif`,
  script: (px) => `400 ${px}px "Pinyon Script",cursive`,
  body: (px) => `400 ${px}px "EB Garamond",Georgia,serif`,
  bodyI: (px) => `italic 400 ${px}px "EB Garamond",Georgia,serif`
};
function txt(s, x, y, font, col, align = 'center', shadow = true) {
  ctx.font = font; ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 10; }
  ctx.fillText(s, x, y); ctx.shadowBlur = 0;
}
// ornamento art déco
function deco(x, y, w, col = '#d8b46a', a = 1) {
  ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x - 14, y); ctx.moveTo(x + 14, y); ctx.lineTo(x + w / 2, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - w / 2 + 10, y + 4); ctx.lineTo(x - 20, y + 4); ctx.moveTo(x + 20, y + 4); ctx.lineTo(x + w / 2 - 10, y + 4); ctx.globalAlpha *= 0.5; ctx.stroke(); ctx.globalAlpha /= 0.5;
  ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 7, y); ctx.closePath(); ctx.fill();
  [-1, 1].forEach(d => { ctx.beginPath(); ctx.arc(x + d * 11, y, 2, 0, TAU); ctx.fill(); });
  ctx.restore();
}
// grano de película y viñeta
let grain = null;
function makeGrain() {
  const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'); const id = g.createImageData(160, 160);
  for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 22; }
  g.putImageData(id, 0, 0); grain = ctx.createPattern(c, 'repeat');
}
function finish(t) {
  const v = ctx.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(4,4,14,.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  if (grain) { ctx.save(); ctx.translate((t * 97) % 160, (t * 61) % 160); ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = grain; ctx.fillRect(-160, -160, W + 320, H + 320); ctx.restore(); }
}

// ---------------- más personajes ----------------
function drawMouse(x, y, s, t, mood = 0, flip = false) {
  const c = ctx; c.save(); c.translate(x, y); c.scale(flip ? -s : s, s);
  const bob = Math.sin(t * 3) * 1.5;
  c.strokeStyle = '#d99aa2'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(48, -30); c.bezierCurveTo(95, -25, 92, -85, 64, -78); c.stroke();
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 2, 50, 8, 0, 0, TAU); c.fill();
  const bg = c.createRadialGradient(-10, -60, 5, 0, -45, 60); bg.addColorStop(0, '#a3a3ae'); bg.addColorStop(1, '#7c7c88');
  c.fillStyle = bg; c.beginPath(); c.ellipse(0, -42 + bob, 50, 44, 0, 0, TAU); c.fill();
  // kilt
  c.save(); c.beginPath(); c.ellipse(0, -42 + bob, 50, 44, 0, 0, TAU); c.clip();
  c.fillStyle = tartan || '#6e1b2d'; c.fillRect(-55, -38 + bob, 110, 50);
  c.strokeStyle = '#2a1a0a'; c.lineWidth = 3; c.beginPath(); c.moveTo(-55, -38 + bob); c.lineTo(55, -38 + bob); c.stroke();
  c.fillStyle = tartan || '#6e1b2d'; c.beginPath(); c.moveTo(-30, -84); c.lineTo(-14, -84); c.lineTo(40, -30); c.lineTo(24, -30); c.fill();
  c.restore();
  c.fillStyle = '#e2d2a8'; c.beginPath(); c.ellipse(0, -24 + bob, 8, 10, 0, 0, TAU); c.fill();
  c.fillStyle = '#d99aa2'; c.beginPath(); c.ellipse(-22, -2, 14, 6, 0, 0, TAU); c.ellipse(22, -2, 14, 6, 0, 0, TAU); c.fill();
  // cabeza
  [-30, 30].forEach(ex => { c.fillStyle = '#8a8a96'; c.beginPath(); c.arc(ex, -112 + bob, 24, 0, TAU); c.fill(); c.fillStyle = '#e6a8b0'; c.beginPath(); c.arc(ex, -111 + bob, 15, 0, TAU); c.fill(); });
  c.fillStyle = '#9696a2'; c.beginPath(); c.ellipse(0, -86 + bob, 38, 34, 0, 0, TAU); c.fill();
  const bl = blinkAmt(t, 1.4);
  [-14, 14].forEach(ex => { c.save(); c.translate(ex, -90 + bob); c.scale(1, 1 - bl * 0.9); c.fillStyle = '#141414'; c.beginPath(); c.ellipse(0, 0, 5.5, 7, 0, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(2, -3, 2, 0, TAU); c.fill(); c.restore(); });
  c.fillStyle = '#e07a8a'; c.beginPath(); c.ellipse(0, -76 + bob, 6, 4.5, 0, 0, TAU); c.fill();
  c.strokeStyle = '#3a3a3a'; c.lineWidth = 2; c.beginPath();
  if (mood > 0) { c.moveTo(-8, -68 + bob); c.quadraticCurveTo(0, -60 + bob, 8, -68 + bob); } else if (mood < 0) { c.moveTo(-7, -63 + bob); c.quadraticCurveTo(0, -69 + bob, 7, -63 + bob); } else { c.moveTo(-6, -66 + bob); c.lineTo(6, -66 + bob); }
  c.stroke();
  c.strokeStyle = 'rgba(60,60,60,.7)'; c.lineWidth = 1; [-4, 3].forEach(dy => { c.beginPath(); c.moveTo(-10, -74 + dy + bob); c.lineTo(-38, -78 + dy * 2 + bob); c.moveTo(10, -74 + dy + bob); c.lineTo(38, -78 + dy * 2 + bob); c.stroke(); });
  // mugre
  c.fillStyle = 'rgba(85,62,40,.6)'; [[-20, -100, 7], [18, -64, 5], [-26, -46, 9], [20, -40, 7]].forEach(([a, b, r]) => { c.beginPath(); c.ellipse(a, b + bob, r, r * 0.7, 0.3, 0, TAU); c.fill(); });
  c.restore();
}
const VILL = {
  gaitero: { skin: '#e8c2a2', hair: '#b8b8b8', coat: '#3c4a2a', hat: 'tam', beard: true },
  nina: { skin: '#f2cdb0', hair: '#c47a3a', coat: '#7a3a4a', hat: 'none', braids: true },
  panadera: { skin: '#e2b592', hair: '#4a2a18', coat: '#8a6a4a', hat: 'cap', apron: true },
  pastor: { skin: '#d9a985', hair: '#2c1c12', coat: '#5a4a6a', hat: 'tam', beard: false }
};
function drawVillager(kind, x, y, s, t, sad) {
  const v = VILL[kind], c = ctx; c.save(); c.translate(x, y + Math.sin(t * 1.8) * 1.5); c.scale(s, s);
  c.fillStyle = v.coat; c.beginPath(); c.moveTo(-70, 0); c.bezierCurveTo(-70, -70, -40, -96, 0, -98); c.bezierCurveTo(40, -96, 70, -70, 70, 0); c.fill();
  if (v.apron) { c.fillStyle = '#efe4cf'; c.fillRect(-30, -70, 60, 70); }
  c.fillStyle = tartan || '#6e1b2d'; c.beginPath(); c.moveTo(-40, -92); c.lineTo(-26, -96); c.lineTo(30, 0); c.lineTo(10, 0); c.fill();
  c.fillStyle = v.skin; c.fillRect(-10, -112, 20, 18);
  if (v.braids) { c.fillStyle = v.hair; [-1, 1].forEach(d => { c.beginPath(); c.ellipse(d * 34, -120, 9, 26, d * 0.2, 0, TAU); c.fill(); }); }
  c.fillStyle = v.skin; c.beginPath(); c.ellipse(0, -142, 32, 38, 0, 0, TAU); c.fill();
  c.fillStyle = v.hair; c.beginPath(); c.ellipse(0, -166, 33, 18, 0, Math.PI, TAU); c.fill();
  if (v.beard) { c.fillStyle = v.hair; c.beginPath(); c.moveTo(-28, -140); c.quadraticCurveTo(-24, -98, 0, -96); c.quadraticCurveTo(24, -98, 28, -140); c.quadraticCurveTo(0, -122, -28, -140); c.fill(); }
  const bl = blinkAmt(t, kind.length);
  [-12, 12].forEach(ex => { c.save(); c.translate(ex, -146); c.scale(1, 1 - bl * 0.9); c.fillStyle = '#2a1a10'; c.beginPath(); c.arc(0, 0, 3.6, 0, TAU); c.fill(); c.restore();
    c.strokeStyle = '#3a2a1a'; c.lineWidth = 2; c.beginPath(); if (sad) { c.moveTo(ex - 7, -156 + (ex < 0 ? 2 : -2) * -1); c.lineTo(ex + 7, -156 + (ex < 0 ? -2 : 2) * -1); } else { c.moveTo(ex - 6, -155); c.quadraticCurveTo(ex, -159, ex + 6, -155); } c.stroke(); });
  c.strokeStyle = '#7a3a3a'; c.lineWidth = 2.2; c.beginPath();
  if (sad) { c.moveTo(-9, -122); c.quadraticCurveTo(0, -128, 9, -122); } else { c.moveTo(-10, -126); c.quadraticCurveTo(0, -118, 10, -126); } c.stroke();
  c.fillStyle = 'rgba(230,130,130,.25)'; c.beginPath(); c.ellipse(-20, -132, 6, 4, 0, 0, TAU); c.ellipse(20, -132, 6, 4, 0, 0, TAU); c.fill();
  if (v.hat === 'tam') { c.fillStyle = '#1b2a5e'; c.beginPath(); c.ellipse(4, -176, 38, 12, -0.12, 0, TAU); c.fill(); c.fillStyle = '#6e1b2d'; c.beginPath(); c.arc(8, -190, 6, 0, TAU); c.fill(); }
  if (v.hat === 'cap') { c.fillStyle = '#f4ecdc'; c.beginPath(); c.ellipse(0, -172, 36, 16, 0, Math.PI, TAU); c.fill(); c.fillRect(-36, -174, 72, 6); }
  if (sad) { c.fillStyle = 'rgba(160,200,255,.8)'; c.beginPath(); c.ellipse(-14, -136 + (t * 30) % 14, 2.5, 4, 0, 0, TAU); c.fill(); }
  c.restore();
}
function drawBird(x, y, s, t, cold) {
  const c = ctx; c.save(); c.translate(x, y); c.scale(s, s); const sh = cold ? Math.sin(t * 40) * 1.5 : 0; c.translate(sh, 0);
  c.fillStyle = '#5a3a2a'; c.fillRect(-30, 0, 60, 5);
  c.fillStyle = '#c24a3a'; c.beginPath(); c.ellipse(0, -20, 20, 18, 0, 0, TAU); c.fill();
  c.fillStyle = '#7a5a3a'; c.beginPath(); c.ellipse(6, -26, 18, 14, 0.2, Math.PI, TAU); c.fill();
  c.fillStyle = '#6a4a30'; c.beginPath(); c.ellipse(10, -18, 14, 9, 0.4, 0, TAU); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.arc(-8, -26, 2.6, 0, TAU); c.fill();
  c.fillStyle = '#e8b04a'; c.beginPath(); c.moveTo(-18, -24); c.lineTo(-27, -21); c.lineTo(-18, -19); c.fill();
  if (cold) { c.fillStyle = 'rgba(200,230,255,.8)'; for (let i = 0; i < 3; i++) star(-20 + i * 20, -52 - ((t * 20 + i * 7) % 12), 3); }
  c.restore();
}
function drawSheep(x, y, s, t, hungry) {
  const c = ctx; c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#2a2a2a'; [[-18, 0], [-6, 2], [10, 2], [22, 0]].forEach(([a]) => c.fillRect(a - 3, -16, 6, 16));
  c.fillStyle = '#f4f0e6'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-24 + (i % 5) * 12, -30 - Math.floor(i / 5) * 10, 11, 0, TAU); c.fill(); }
  c.fillStyle = '#2a2a2a'; c.beginPath(); c.ellipse(-34, -34 + (hungry ? 6 : 0), 10, 13, -0.3, 0, TAU); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(-37, -37 + (hungry ? 6 : 0), 2, 0, TAU); c.fill();
  c.restore();
}
function drawFlower(x, y, s, t, wilt) {
  const c = ctx; c.save(); c.translate(x, y); c.scale(s, s);
  c.fillStyle = '#7a4a2a'; c.beginPath(); c.moveTo(-18, 0); c.lineTo(18, 0); c.lineTo(14, -18); c.lineTo(-14, -18); c.fill();
  c.strokeStyle = '#3f6a35'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -18); c.quadraticCurveTo(wilt ? 14 : 0, -40, wilt ? 16 : 0, -52); c.stroke();
  c.save(); c.translate(wilt ? 16 : 0, wilt ? -44 : -58); c.rotate(wilt ? 1.2 : 0); hortensia(0, 0, 0.7, t, true); c.restore();
  c.restore();
}
function drawItem(k, x, y, r) {
  const c = ctx; c.save(); c.translate(x, y); const s = r / 26; c.scale(s, s);
  if (k === 'manta') { c.fillStyle = tartan || '#6e1b2d'; c.beginPath(); c.moveTo(-20, -14); c.lineTo(20, -18); c.lineTo(22, 16); c.lineTo(-18, 18); c.fill(); c.strokeStyle = '#d8b46a'; c.lineWidth = 2; c.stroke(); }
  if (k === 'agua') { c.fillStyle = '#7fb6e8'; c.beginPath(); c.moveTo(0, -20); c.bezierCurveTo(14, -2, 14, 16, 0, 16); c.bezierCurveTo(-14, 16, -14, -2, 0, -20); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-4, 4, 3, 6, 0, 0, TAU); c.fill(); }
  if (k === 'abrazo') { c.fillStyle = '#d4566e'; heart(0, 4, 18); }
  if (k === 'pan') { c.fillStyle = '#d9a35a'; c.beginPath(); c.ellipse(0, 2, 20, 13, 0, 0, TAU); c.fill(); c.strokeStyle = '#a06a2a'; c.lineWidth = 2; [-8, 0, 8].forEach(d => { c.beginPath(); c.moveTo(d - 3, -6); c.lineTo(d + 3, 8); c.stroke(); }); }
  c.restore();
}
function drawTreasure(name, x, y, s, t) {
  const c = ctx; c.save(); c.translate(x, y); c.scale(s, s);
  if (name === 'Açaí bowl') { c.fillStyle = '#c99a62'; c.beginPath(); c.moveTo(-22, -4); c.quadraticCurveTo(0, 26, 22, -4); c.fill(); c.fillStyle = '#4b1d52'; c.beginPath(); c.ellipse(0, -4, 22, 6, 0, 0, TAU); c.fill(); c.fillStyle = '#f6e6a8'; c.beginPath(); c.arc(-8, -6, 4, 0, TAU); c.arc(4, -7, 4, 0, TAU); c.fill(); c.fillStyle = '#d8344a'; c.beginPath(); c.arc(12, -6, 3, 0, TAU); c.fill(); }
  if (name === 'Profiteroles') { c.fillStyle = '#f4ecdc'; c.beginPath(); c.ellipse(0, 4, 26, 6, 0, 0, TAU); c.fill(); c.fillStyle = '#e0b070'; [[-12, -4], [0, -6], [12, -4], [-6, -14], [6, -14], [0, -22]].forEach(([a, b]) => { c.beginPath(); c.arc(a, b, 7, 0, TAU); c.fill(); }); c.fillStyle = '#4a2414'; c.beginPath(); c.ellipse(0, -18, 12, 6, 0, 0, TAU); c.fill(); }
  if (name === 'Falafel') { c.fillStyle = '#e8dcc4'; c.beginPath(); c.ellipse(0, 4, 24, 6, 0, 0, TAU); c.fill(); c.fillStyle = '#8a5a2a'; [[-10, -2], [8, -2], [0, -10]].forEach(([a, b]) => { c.beginPath(); c.arc(a, b, 7, 0, TAU); c.fill(); }); c.fillStyle = '#5a8a3a'; c.fillRect(-16, -2, 6, 3); }
  if (name === 'Gorrito de seda') { c.fillStyle = '#8a2a4a'; c.beginPath(); c.ellipse(0, 0, 22, 14, 0, Math.PI, TAU); c.quadraticCurveTo(0, 6, -22, 0); c.fill(); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-6, -8, 8, 3, -0.3, 0, TAU); c.fill(); }
  c.fillStyle = `rgba(255,236,170,${(Math.sin(t * 3) * 0.5 + 0.5) * 0.9})`; star(22, -18, 5);
  c.restore();
}

// ---------------- UI helpers ----------------
function show(id) { ['talk', 'parch', 'env'].forEach(k => $(k).classList.toggle('on', k === id)); }
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2800); }
let talkCb = null, talkReady = 0;
function say(who, text, cb, vname) {
  const T = $('talk'); T.querySelector('.who').textContent = who; T.querySelector('.txt').textContent = text;
  T.querySelector('.opts').innerHTML = ''; T.querySelector('.hint').style.display = '';
  show('talk'); talkCb = cb; talkReady = performance.now() + 450;
  if (vname) voice(vname);
}
function ask(who, text, opts, onPick) {
  const T = $('talk'); T.querySelector('.who').textContent = who; T.querySelector('.txt').textContent = text;
  T.querySelector('.hint').style.display = 'none'; talkCb = null;
  const box = T.querySelector('.opts'); box.innerHTML = '';
  opts.forEach((o, i) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = o; b.onclick = e => { e.stopPropagation(); onPick(i, b); }; box.appendChild(b); });
  show('talk');
}
$('talk').addEventListener('click', () => { if (performance.now() < talkReady || !talkCb) return; const cb = talkCb; talkCb = null; cb(); });
function story(steps, done) {
  let i = 0; const next = () => {
    if (i >= steps.length) { done && done(); return; }
    const st = steps[i++]; if (st.set) st.set();
    say(st.who || '', st.t, next, st.v);
  }; next();
}

// ---------------- contenido ----------------
const CHAPTERS = [
  { name: 'Su voz', sub: 'Devuelve la música', sound: 'Volvió la música', end: '12_cap_voz', poem: 0 },
  { name: 'Cómo cuida a los que la rodean', sub: 'Cuida a cada habitante', sound: 'Volvió el canto de los pájaros', end: '13_cap_lo_que_te_rodea' },
  { name: 'Su empatía', sub: 'Escucha a quien nadie escucha', sound: 'Volvieron las palabras', end: '14_cap_empatia', poem: 1 },
  { name: 'Su amor por ayudar', sub: 'Rescata al ratón Adrián', sound: 'Volvió la voz de Adrián', end: '15_cap_ayudar' },
  { name: 'Su dedicación', sub: 'La prueba de la Reina', sound: 'Volvió el fuego del hogar', end: '16_cap_dedicacion' },
  { name: 'Su risa', sub: 'Devuelve el color y las estrellas', sound: 'Volvieron las risas', end: null },
  { name: 'Su forma de amar', sub: 'El final de la aventura', sound: 'Volvieron todos los sonidos', end: '18_cap_forma_de_amar', poem: 2 }
];
const POEMS = [
  { title: 'A Red, Red Rose', by: 'Robert Burns · Escocia, 1794', lines: [
    ['O my Luve is like a red, red rose\nThat\u2019s newly sprung in June;\nO my Luve is like the melody\nThat\u2019s sweetly play\u2019d in tune.', 'Mi amor es como una rosa roja, roja, recién brotada en junio; mi amor es como la melodía que suena dulce y afinada.'],
    ['So fair art thou, my bonnie lass,\nSo deep in luve am I;\nAnd I will luve thee still, my dear,\nTill a\u2019 the seas gang dry.', 'Tan bella eres, mi linda muchacha, tan hondo es mi amor, que te seguiré amando, mi vida, hasta que se sequen los mares.'],
    ['Till a\u2019 the seas gang dry, my dear,\nAnd the rocks melt wi\u2019 the sun;\nI will luve thee still, my dear,\nWhile the sands o\u2019 life shall run.', 'Hasta que se sequen los mares, mi vida, y el sol derrita las rocas; te seguiré amando, mi vida, mientras corran las arenas de la vida.'],
    ['And fare thee weel, my only luve!\nAnd fare thee weel awhile!\nAnd I will come again, my luve,\nThough it were ten thousand mile.', 'Y adiós, mi único amor, adiós por un tiempo. Volveré a ti, mi amor, aunque fueran diez mil millas.']] },
  { title: 'How Do I Love Thee?', by: 'Elizabeth Barrett Browning · 1850', lines: [
    ['How do I love thee? Let me count the ways.\nI love thee to the depth and breadth and height\nMy soul can reach, when feeling out of sight\nFor the ends of being and ideal grace.', '¿Cómo te amo? Déjame contar las formas. Te amo hasta lo hondo, lo ancho y lo alto que mi alma alcanza cuando busca, más allá de lo visible, el sentido de la vida y la gracia ideal.'],
    ['I love thee to the level of every day\u2019s\nMost quiet need, by sun and candle-light.\nI love thee freely, as men strive for right.\nI love thee purely, as they turn from praise.', 'Te amo en cada necesidad callada de cada día, a la luz del sol y de las velas. Te amo libremente, como quien lucha por lo justo. Te amo con pureza, como quien no busca aplausos.'],
    ['I love thee with the passion put to use\nIn my old griefs, and with my childhood\u2019s faith.\nI love thee with a love I seemed to lose\nWith my lost saints. I love thee with the breath,\nSmiles, tears, of all my life; and, if God choose,\nI shall but love thee better after death.', 'Te amo con la pasión de mis viejas penas y con la fe de mi infancia. Te amo con un amor que creí perdido. Te amo con el aliento, las sonrisas y las lágrimas de toda mi vida; y si Dios lo quiere, te amaré aún más después de la muerte.']] },
  { title: 'Rima XXIII', by: 'Gustavo Adolfo Bécquer · 1871', lines: [
    ['Por una mirada, un mundo;\npor una sonrisa, un cielo;\npor un beso... ¡yo no sé\nqué te diera por un beso!', null]] }
];
const LETTERS = [
  { sal: 'Mi bebé de amor:', p: ['Tu voz no es como la de cualquier persona. Es una melodía, y transmite más que una canción, más que cualquier sonido de la naturaleza. No hay nada en el mundo más agradable de oír.', 'Tu voz me abraza con cada sonido. Me basta con escucharte para relajarme, y cuando estamos lejos, es lo que más me tranquiliza.', 'Y cuando me dices \u201ctú puedes con esto\u201d, te creo. Esas palabras me dan fuerza para seguir adelante, siempre.', 'Tu voz me cambia el ánimo, mi chiquita. Me hace el más feliz.'], sig: 'Con todo mi amor,\nAdrián' },
  { sal: 'Mi princesa:', p: ['Tú cuidas a todos porque sabes ver el niño interior de cada persona. Siempre estás atenta a cómo se sienten los demás. Comprendes sin juzgar, y aun en los momentos difíciles mantienes la calma y el corazón abierto.', 'Y a mí me cuidas siempre, sin importar la situación.', 'Cada vez que te veo cuidar a alguien, me acuerdo de cuánto te amo y de cuánto mereces todo lo bonito de este mundo.', 'Eres la mejor, mi chiquita.'], sig: 'Con todo mi amor,\nAdrián' },
  { sal: 'Mi bebé de amor:', p: ['Cuando te cuento algo, te fijas en detalles que nadie más notaría. Siempre quieres saber cómo me siento, qué sueño, qué metas tengo. Quieres que los demás estén bien, aunque a veces eso te cueste a ti.', 'Esos gestos que para otros pueden parecer pequeños, contigo, con tus amigos, con todos, dicen muchísimo de lo grande que es tu corazón y de lo mucho que te importan los demás.', 'Contigo me desahogo como nunca lo he hecho con nadie. Hablar contigo se siente más en casa que cualquier lugar o persona.', 'Después de cada conversación contigo, me siento el más afortunado del mundo.'], sig: 'Con todo mi amor,\nAdrián' },
  { sal: 'Mi princesa:', p: ['Cuando el trabajo y los estudios me agobian, tú eres mi roca. Mi motivación. Lo que me sostiene, pase lo que pase.', 'Eres la persona más comprensiva que puede existir. Siempre te ofreces, siempre estás ahí para ayudar, y das los mejores consejos del mundo.', 'Estás para los que quieres incluso en sus peores días, aunque a veces eso te cueste a ti.', 'No sé qué haría sin ti, mi chiquita. Eres la mejor.'], sig: 'Con todo mi amor,\nAdrián' },
  { sal: 'Mi bebé de amor:', p: ['Todo lo que haces, lo haces con el alma: tus planes, tu familia, y sobre todo nosotros. Cuidas esta relación con una dedicación que me llena el corazón.', 'Cuando algo te cuesta, no te rindes. Sigues adelante, aunque duela, aunque sea difícil.', 'Viéndote aprendí lo que es la verdadera disciplina, la que nace cuando de verdad quieres algo. Me inspiras a ser mejor cada día.', 'Te admiro muchísimo, mi chiquita.'], sig: 'Con todo mi amor,\nAdrián' },
  { sal: 'Mi princesa:', p: ['Tu risa es como una cuerda que hace girar mi corazón. Cuando ríes, siento que las estrellas brillan y que el mundo se pinta de colores.', 'Nada me emociona ni me llena más que verte feliz. Tu risa, cuando estás contenta, es lo más auténtico y maravilloso que existe.', 'Me acuerdo de cuando te fui a buscar a Caracas y te vi riéndote con tus amigos de sus chistes internos. Se me llenó el corazón de ternura al verte así, feliz, compartiendo con todos.', 'Para mí no hay felicidad más grande que saber que estás bien.'], sig: 'Con todo mi amor,\nAdrián' },
  { sal: 'Mi bebé de amor, mi princesa, mi chiquita:', p: ['Tú amas desde lo más profundo. Nunca te fuerzas a querer: cuando amas algo, lo adoras de verdad, desde adentro.', 'Me lo demuestras en todo: en cómo te preocupas por mí, en tu interés, en tus manualidades, tus cartas y cada detalle que haces con tus manos y tu corazón. Nada en el mundo me llena tanto.', 'Desde el 15/12/23 no he dejado de sentirme amado ni un solo día.', 'Por eso hice este reino para ti. Todo lo que viste aquí, tu voz, tu cuidado, tu empatía, tu ayuda, tu dedicación y tu risa, es lo que yo veo en ti cada día.', 'Te amo con todo lo que soy.'], sig: 'Adrián' }
];
const TREASURES = ['Hortensias', 'Açaí bowl', 'Profiteroles', 'Falafel', 'Gorrito de seda'];
const ORN = '<svg class="orn" viewBox="0 0 150 22"><path d="M4 11h52M94 11h52M14 15h38M98 15h38" stroke="#6e1b2d" stroke-width="1"/><path d="M75 3l8 8-8 8-8-8z" fill="#9a6a2a"/><circle cx="62" cy="11" r="2" fill="#6e1b2d"/><circle cx="88" cy="11" r="2" fill="#6e1b2d"/></svg>';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------- escenas ----------------
let scene = 'tap', sceneT = 0, last = performance.now() / 1000;
let hotspots = [];
function go(s) { scene = s; sceneT = 0; hotspots = []; }
const unlocked = n => n === 1 || save.done.includes(n - 1);
const satNow = () => Math.min(1, 0.12 + save.done.length * 0.13);
function treasureSpot(name, x, y) {
  if (save.found.includes(name)) return;
  drawTreasure(name, x, y, 0.9 * S, performance.now() / 1000);
  hotspots.push({ x, y, r: 34 * S, name });
}
function tryTreasure(x, y) {
  for (const h of hotspots) if (Math.hypot(x - h.x, y - h.y) < h.r && !save.found.includes(h.name)) {
    save.found.push(h.name); store(); burst(h.x, h.y, 30, '#ffe7a0', 160, 1.2, 3); harp(79, 0, 0.35); harp(83, 0, 0.3);
    toast('Tesoro encontrado: ' + h.name.toLowerCase() + ' (' + save.found.length + ' de ' + TREASURES.length + ')'); return true;
  }
  return false;
}

// ===== CAPÍTULO 1 · el arpa =====
const PHRASES = [
  { bpm: 72, travel: 2.4, notes: [[0, 62], [1, 66], [2, 69], [3, 66], [4, 67], [5, 71], [6, 69], [7, 66], [8, 64], [9, 67], [10, 66], [12, 62]] },
  { bpm: 84, travel: 2.1, notes: [[0, 69], [1, 71], [1.5, 73], [2, 74], [3, 73], [4, 71], [5, 69], [5.5, 71], [6, 69], [7, 66], [8, 67], [9, 69], [9.5, 71], [10, 69], [11, 66], [12, 62]] },
  { bpm: 96, travel: 1.8, notes: [[0, 74], [0.5, 73], [1, 71], [2, 69], [2.5, 71], [3, 73], [4, 74], [5, 76], [5.5, 74], [6, 73], [7, 71], [8, 69], [8.5, 71], [9, 73], [10, 74], [10.5, 71], [11, 69], [12, 66], [13, 69], [14, 74]] }
];
const laneOf = m => m < 67 ? 0 : m < 72 ? 1 : 2;
const laneX = l => W * (0.24 + l * 0.26), hitY = () => H * 0.47;
let G = null; // estado del juego activo
function msg(text, d = 2.4) { G.msg = text; G.msgT = d; }
function drawMsg(dt) {
  if (!(G.msgT > 0)) return; G.msgT -= dt; ctx.globalAlpha = clamp(G.msgT, 0, 1);
  txt(G.msg, W / 2, H * 0.3, F.titleI(27 * S), '#fff3d0'); ctx.globalAlpha = 1;
}
function progressBar(p, label) {
  const bw = W * 0.6, bx = (W - bw) / 2, by = 26 + safeTop();
  ctx.fillStyle = 'rgba(8,10,28,.6)'; ctx.fillRect(bx, by, bw, 6 * S);
  ctx.fillStyle = '#d8b46a'; ctx.fillRect(bx, by, bw * clamp(p, 0, 1), 6 * S);
  ctx.strokeStyle = 'rgba(216,180,106,.6)'; ctx.lineWidth = 1; ctx.strokeRect(bx - 3, by - 3, bw + 6, 6 * S + 6);
  txt(label, W / 2, by + 26 * S, F.sc(13 * S), '#f4ead6');
}
function startPhrase(i) {
  const P = PHRASES[i], spb = 60 / P.bpm;
  Object.assign(G, { phase: i, t: -1.2, hits: 0, streak: 0, res: null, travel: P.travel });
  G.notes = P.notes.map(([b, m]) => ({ t: P.travel + b * spb, lane: laneOf(m), m, hit: false, miss: false, ht: 0 }));
  G.end = G.notes[G.notes.length - 1].t + 1.2;
  msg(['Primera estrofa', 'Segunda estrofa', 'Última estrofa'][i], 2.2);
}
const CH1 = {
  start() { G = { sat: 0.05, satTo: 0.05, sing: 0, pops: [], layer: 0, fx: [] }; setWind(0.05); setArp(false); setDrone(0); startPhrase(0); },
  tap(x) {
    if (G.res) return; const lane = x < W * 0.37 ? 0 : x < W * 0.63 ? 1 : 2; G.fx.push({ lane, life: 0.35 });
    let best = null, bd = 9; for (const n of G.notes) { if (n.hit || n.miss || n.lane !== lane) continue; const d = Math.abs(n.t - G.t); if (d < bd) { bd = d; best = n; } }
    if (best && bd < 0.24) {
      best.hit = true; best.ht = G.t; G.hits++; G.streak++; harp(best.m, 0, 0.55); if (G.layer >= 1) harp(best.m - 12, 0, 0.2); G.sing = 1;
      const pf = bd < 0.09; burst(laneX(lane), hitY(), pf ? 22 : 12, pf ? '#ffe7a0' : '#f3d58a', 160, 0.9);
      G.pops.push({ x: laneX(lane), y: hitY() - 34 * S, txt: pf ? 'Perfecto' : 'Bien', life: 0.8 });
      if (G.streak % 7 === 0 && !talking()) cheer();
    }
  },
  update(dt, t) {
    G.t += dt; G.sing = Math.max(0, G.sing - dt * 2.2); G.sat += (G.satTo - G.sat) * Math.min(1, dt * 1.5);
    drawBg(G.sat, false); drawAtmos(t, 0.3 + G.sat * 0.7);
    for (let l = 0; l < 3; l++) {
      const x = laneX(l), fx = G.fx.filter(f => f.lane === l).reduce((a, f) => Math.max(a, f.life), 0);
      const g = ctx.createLinearGradient(0, H * 0.08, 0, H * 0.62); g.addColorStop(0, 'rgba(216,180,106,0)'); g.addColorStop(0.75, `rgba(216,180,106,${0.45 + fx})`); g.addColorStop(1, 'rgba(216,180,106,0)');
      ctx.strokeStyle = g; ctx.lineWidth = (1.5 + fx * 6) * S; ctx.beginPath(); ctx.moveTo(x, H * 0.08); ctx.quadraticCurveTo(x + Math.sin(t * 40) * fx * 14, H * 0.3, x, H * 0.62); ctx.stroke();
      ctx.strokeStyle = `rgba(241,220,160,${0.8 + fx * 0.2})`; ctx.lineWidth = 1.5 * S; ctx.beginPath(); ctx.arc(x, hitY(), 30 * S, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, hitY(), 35 * S, 0, TAU); ctx.globalAlpha = 0.4; ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(241,220,160,${0.06 + fx * 0.5})`; ctx.beginPath(); ctx.arc(x, hitY(), 30 * S, 0, TAU); ctx.fill();
    }
    G.fx.forEach(f => f.life -= dt); G.fx = G.fx.filter(f => f.life > 0);
    const y0 = H * 0.06, y1 = hitY();
    for (const n of G.notes) {
      if (!n.hit && !n.miss && G.t - n.t > 0.24) { n.miss = true; n.ht = G.t; G.streak = 0; thud(); }
      const k = 1 - (n.t - G.t) / G.travel; if (k < 0) continue; const x = laneX(n.lane);
      if (n.hit) { const e = (G.t - n.ht) / 0.6; if (e > 1) continue; ctx.globalAlpha = 1 - e; ctx.fillStyle = '#ffe7a0'; star(x + (W / 2 - x) * e, y1 + (H * 0.66 - y1) * e, 10 * S); ctx.globalAlpha = 1; continue; }
      if (n.miss) { const e = (G.t - n.ht) / 0.5; if (e > 1) continue; ctx.globalAlpha = 1 - e; ctx.fillStyle = '#9aa0b4'; ctx.beginPath(); ctx.arc(x, y1 + e * 40, 14 * S * (1 + e), 0, TAU); ctx.fill(); ctx.globalAlpha = 1; continue; }
      const y = y0 + (y1 - y0) * k;
      const gg = ctx.createRadialGradient(x, y, 2, x, y, 30 * S); gg.addColorStop(0, 'rgba(255,255,255,.95)'); gg.addColorStop(0.35, 'rgba(214,218,240,.7)'); gg.addColorStop(1, 'rgba(214,218,240,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, 30 * S, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3a3f66'; ctx.font = `${22 * S}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('\u266A', x, y + 1); ctx.textBaseline = 'alphabetic';
    }
    drawPierina(W * 0.5, H * 1.02, 0.95 * S, t, G.sing, false); drawFrog(W * 0.86, H * 0.97, 0.62 * S, t, talking());
    if (G.sing > 0.9 && Math.random() < 0.5) G.pops.push({ x: W * 0.5 + rnd(-10, 10), y: H * 1.02 - 300 * 0.95 * S, txt: '\u266B', life: 1.2, note: true });
    for (const p of G.pops) { p.life -= dt; p.y -= dt * (p.note ? 50 : 30); ctx.globalAlpha = clamp(p.life / 0.5, 0, 1);
      if (p.note) { ctx.fillStyle = '#ffe7a0'; ctx.font = `${26 * S}px serif`; ctx.textAlign = 'center'; ctx.fillText(p.txt, p.x + Math.sin(p.life * 5) * 10, p.y); } else txt(p.txt, p.x, p.y, F.titleI(20 * S), '#fff3d0'); }
    ctx.globalAlpha = 1; G.pops = G.pops.filter(p => p.life > 0);
    progressBar((G.phase + clamp(G.hits / G.notes.length, 0, 1)) / 3, 'la música de las Highlands');
    if (!G.res && G.t > G.end) {
      if (G.hits / G.notes.length >= 0.7) {
        G.res = 'ok'; G.layer++; G.satTo = [0.4, 0.72, 1][G.phase]; burst(W / 2, H * 0.45, 60, '#ffe7a0', 260, 1.6, 3.5);
        if (G.phase === 0) setDrone(0.6); if (G.phase === 1) { setDrone(1); setWind(0.02); }
        if (G.phase < 2) { msg(['Volvió el primer sonido', 'Las gaitas despiertan'][G.phase]); later(2600, () => startPhrase(G.phase + 1)); }
        else { msg('La música volvió'); setWind(0); later(2600, () => complete(1)); }
      } else { G.res = 'fail'; msg('Casi, casi… otra vez'); fail(); later(3000, () => startPhrase(G.phase)); }
    }
    drawMsg(dt);
  }
};
function cheer() { if (!talking()) voice(['03_acierto1', '04_acierto2', '05_acierto3', '06_acierto4'][Math.floor(Math.random() * 4)]); }
function fail() { voice(Math.random() < 0.5 ? '07_falla1' : '08_falla2'); }
let timers = [];
function later(ms, fn) { const id = setTimeout(fn, ms); timers.push(id); return id; }
function clearLater() { timers.forEach(clearTimeout); timers = []; }

// ===== CAPÍTULO 2 · cuidar =====
const CARE = [
  { who: 'bird', need: 'manta', x: 0.22, y: 0.5, label: 'tiene frío' },
  { who: 'flower', need: 'agua', x: 0.78, y: 0.52, label: 'tiene sed' },
  { who: 'frog', need: 'abrazo', x: 0.24, y: 0.72, label: 'está tristón' },
  { who: 'sheep', need: 'pan', x: 0.76, y: 0.73, label: 'tiene hambre' }
];
const ITEMS = ['manta', 'agua', 'abrazo', 'pan'];
const CH2 = {
  start() { G = { done: 0, goal: 10, miss: 0, sel: -1, needs: CARE.map(() => null), spawn: 1.2, shake: 0 }; setArp(true); setDrone(0); },
  slots() { return ITEMS.map((k, i) => ({ k, x: W * (0.2 + i * 0.2), y: H * 0.9, r: 30 * S })); },
  tap(x, y) {
    if (G.over) return;
    const sl = this.slots(); for (let i = 0; i < sl.length; i++) if (Math.hypot(x - sl[i].x, y - sl[i].y) < sl[i].r + 8) { G.sel = i; harp(67 + i * 2, 0, 0.25); return; }
    CARE.forEach((c, i) => {
      const cx = W * c.x, cy = H * c.y; if (Math.hypot(x - cx, y - cy) > 62 * S) return;
      const n = G.needs[i]; if (!n || G.sel < 0) return;
      if (ITEMS[G.sel] === c.need) {
        G.needs[i] = null; G.done++; burst(cx, cy - 30 * S, 26, '#ffd0dc', 150, 1.1, 3); harp(74, 0, 0.4); harp(78, 0, 0.3);
        if (G.done % 4 === 0) cheer();
        if (G.done >= G.goal) { G.over = true; msg('Todos están bien cuidados'); later(2400, () => complete(2)); }
      } else { G.shake = 0.4; thud(); }
    });
  },
  update(dt, t) {
    drawBg(satNow(), false); drawAtmos(t, 0.7);
    ctx.fillStyle = 'rgba(8,10,28,.25)'; ctx.fillRect(0, 0, W, H);
    treasureSpot('Açaí bowl', W * 0.5, H * 0.62);
    if (!G.over) {
      G.spawn -= dt;
      if (G.spawn <= 0) { const free = G.needs.map((n, i) => n ? -1 : i).filter(i => i >= 0); if (free.length) { const i = free[Math.floor(Math.random() * free.length)]; G.needs[i] = { life: 7.5, max: 7.5 }; } G.spawn = 2.4 - Math.min(1, G.done * 0.08); }
      G.needs.forEach((n, i) => { if (!n) return; n.life -= dt; if (n.life <= 0) { G.needs[i] = null; G.miss++; thud();
        if (G.miss >= 4) { G.over = true; msg('Alguien se quedó esperando… otra vez', 2.6); fail(); later(2800, () => this.start()); } } });
    }
    CARE.forEach((c, i) => {
      const cx = W * c.x, cy = H * c.y, n = G.needs[i], need = !!n;
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(cx, cy + 4, 50 * S, 10 * S, 0, 0, TAU); ctx.fill();
      if (c.who === 'bird') drawBird(cx, cy, 1.4 * S, t, need);
      if (c.who === 'flower') drawFlower(cx, cy, 1.4 * S, t, need);
      if (c.who === 'frog') drawFrog(cx, cy, 0.65 * S, t, talking());
      if (c.who === 'sheep') drawSheep(cx, cy, 1.5 * S, t, need);
      if (need) {
        const k = n.life / n.max, bx = cx, by = cy - 110 * S;
        ctx.fillStyle = 'rgba(244,234,214,.95)'; ctx.beginPath(); ctx.arc(bx, by, 26 * S, 0, TAU); ctx.fill();
        ctx.strokeStyle = k < 0.35 ? '#c0394f' : '#d8b46a'; ctx.lineWidth = 4 * S; ctx.beginPath(); ctx.arc(bx, by, 30 * S, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
        drawItem(c.need, bx, by, 17 * S);
        txt(c.label, cx, cy + 26 * S, F.bodyI(15 * S), '#f4ead6');
      }
    });
    G.shake = Math.max(0, G.shake - dt);
    // bandeja
    ctx.fillStyle = 'rgba(8,10,28,.7)'; ctx.fillRect(0, H * 0.84, W, H * 0.16);
    ctx.strokeStyle = 'rgba(216,180,106,.6)'; ctx.beginPath(); ctx.moveTo(0, H * 0.84); ctx.lineTo(W, H * 0.84); ctx.stroke();
    this.slots().forEach((s, i) => {
      const sx = s.x + (G.sel === i && G.shake ? Math.sin(t * 60) * 5 : 0);
      ctx.fillStyle = G.sel === i ? 'rgba(216,180,106,.3)' : 'rgba(244,234,214,.08)'; ctx.beginPath(); ctx.arc(sx, s.y, s.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = G.sel === i ? '#f1dca0' : 'rgba(216,180,106,.5)'; ctx.lineWidth = G.sel === i ? 2.5 : 1; ctx.stroke();
      drawItem(s.k, sx, s.y, 20 * S);
    });
    progressBar(G.done / G.goal, 'elige algo de abajo y dáselo a quien lo necesita');
    drawMsg(dt);
  }
};

// ===== CAPÍTULO 3 · empatía =====
const TALKS = [
  { k: 'gaitero', name: 'El viejo gaitero', q: 'Desde que la Reina se llevó el sonido de mi gaita, siento que ya no sirvo para nada.', o: ['¡Ánimo, no es para tanto!', 'Debe ser muy duro sentir eso. Tu música es parte de ti, y la vamos a recuperar juntos.', 'Pues aprende a tocar otra cosa.'], a: 1, thanks: 'Gracias… hace mucho que nadie me escuchaba así.' },
  { k: 'nina', name: 'La pequeña Isla', q: 'Tengo miedo de que nadie me vuelva a escuchar nunca más.', o: ['No llores, que eso es de bebés.', 'Ahora no puedo, estoy ocupada.', 'Yo te escucho. Cuéntame todo lo que sientes, aquí estoy.'], a: 2, thanks: '¿De verdad? Entonces ya no tengo tanto miedo.' },
  { k: 'panadera', name: 'La panadera', q: 'Cociné todo el día y nadie vino a probar nada. Me siento muy sola.', o: ['Gracias por cocinar con tanto cariño. Me quedo un rato contigo, ¿me cuentas cómo lo hiciste?', 'Seguro no estaba tan rico.', 'Mañana será otro día. ¡Chao!'], a: 0, thanks: '¡Ay, princesa! Toma, te guardé lo mejor.' },
  { k: 'pastor', name: 'El pastor', q: 'Perdí a mi oveja favorita y no puedo llamarla porque me quedé sin voz.', o: ['Hay muchas ovejas más.', 'Vamos a buscarla juntos. No estás solo.', 'Eso te pasa por descuidado.'], a: 1, thanks: '¡Mírala, allá está! Gracias por no dejarme solo.' }
];
const CH3 = {
  start() { G = { i: 0, sad: true }; setArp(true); this.next(); },
  next() {
    if (G.i >= TALKS.length) { G.done = true; msg('Volvieron las palabras'); later(2200, () => complete(3)); return; }
    const T = TALKS[G.i]; G.sad = true;
    ask(T.name, T.q, T.o, (pick, btn) => {
      if (pick === T.a) { G.sad = false; harp(74, 0, 0.4); harp(81, 0, 0.3); burst(W / 2, H * 0.4, 30, '#ffe7a0', 180, 1.2, 3); if (G.i === 1) cheer();
        say(T.name, T.thanks, () => { G.i++; this.next(); }); }
      else { btn.classList.remove('no'); void btn.offsetWidth; btn.classList.add('no'); btn.disabled = true; btn.style.opacity = '.45'; thud(); toast('Intenta escuchar de otra forma'); }
    });
  },
  tap() {},
  update(dt, t) {
    drawBg(satNow(), false); drawAtmos(t, 0.7); ctx.fillStyle = 'rgba(8,10,28,.25)'; ctx.fillRect(0, 0, W, H);
    progressBar(G.i / TALKS.length, 'escucha con el corazón');
    if (G.i < TALKS.length) {
      drawVillager(TALKS[G.i].k, W * 0.66, H * 0.6, 1.45 * S, t, G.sad);
      drawPierina(W * 0.27, H * 0.66, 0.6 * S, t, 0, false);
    }
    if (G.i === 2) treasureSpot('Profiteroles', W * 0.86, H * 0.34);
    drawMsg(dt);
  }
};

// ===== CAPÍTULO 4 · ayudar (piedras del lago) =====
const CH4 = {
  start() { G = { round: 0, lens: [3, 4, 5], seq: [], show: true, si: -1, st: 0, inp: 0, glow: [0, 0, 0, 0], free: 0, freed: false }; setArp(false); setDrone(0.4); this.newRound(); },
  stones() { return [[0.2, 0.62], [0.42, 0.55], [0.62, 0.62], [0.82, 0.55]].map(([a, b], i) => ({ i, x: W * a, y: H * b, r: 38 * S })); },
  newRound() { G.seq = Array.from({ length: G.lens[G.round] }, () => Math.floor(Math.random() * 4)); G.show = true; G.si = -1; G.st = 0.9; G.inp = 0; msg('Mira el orden de las piedras', 1.6); },
  tap(x, y) {
    if (G.freed) return;
    if (!G.show) for (const s of this.stones()) if (Math.hypot(x - s.x, y - s.y) < s.r + 10) {
      G.glow[s.i] = 0.5; harp([62, 66, 69, 74][s.i], 0, 0.5);
      if (G.seq[G.inp] === s.i) { G.inp++; if (G.inp === G.seq.length) { G.round++; burst(s.x, s.y, 24, '#ffe7a0', 160, 1, 3);
          if (G.round >= 3) { G.freed = true; G.free = 0; msg('¡El camino está libre!'); later(1800, () => voice('19_raton_rescate')); later(5200, () => complete(4)); }
          else { cheer(); msg('¡Eso es!', 1.4); later(1500, () => this.newRound()); } } }
      else { G.show = true; G.si = 99; thud(); fail(); msg('Ups… otra vez', 1.8); later(2200, () => { G.si = -1; G.st = 0.9; G.inp = 0; }); }
      return;
    }
    tryTreasure(x, y);
  },
  update(dt, t) {
    drawBg(satNow(), false); drawAtmos(t, 0.6);
    const lk = ctx.createLinearGradient(0, H * 0.45, 0, H * 0.8); lk.addColorStop(0, 'rgba(40,60,110,.85)'); lk.addColorStop(1, 'rgba(15,25,55,.95)');
    ctx.fillStyle = lk; ctx.fillRect(0, H * 0.46, W, H * 0.3);
    for (let i = 0; i < 18; i++) { ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(((i * 73 + t * 12) % W), H * (0.48 + (i % 9) * 0.03), 30 * S, 1.5); }
    if (G.show && G.si < 90) { G.st -= dt; if (G.st <= 0) { G.si++; if (G.si >= G.seq.length) { G.show = false; msg('Ahora tú', 1.2); } else { const k = G.seq[G.si]; G.glow[k] = 0.55; harp([62, 66, 69, 74][k], 0, 0.45); G.st = 0.75; } } }
    this.stones().forEach(s => {
      G.glow[s.i] = Math.max(0, G.glow[s.i] - dt);
      ctx.fillStyle = '#5d6170'; ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r, s.r * 0.55, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7b7f8e'; ctx.beginPath(); ctx.ellipse(s.x, s.y - 5 * S, s.r * 0.9, s.r * 0.42, 0, 0, TAU); ctx.fill();
      // espiral celta grabada
      ctx.strokeStyle = 'rgba(30,30,40,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let a = 0; a < 12; a += 0.3) ctx.lineTo(s.x + Math.cos(a) * a * 1.6 * S, s.y - 5 * S + Math.sin(a) * a * 0.8 * S); ctx.stroke();
      if (G.glow[s.i] > 0) { ctx.fillStyle = `rgba(255,228,150,${G.glow[s.i] * 1.4})`; ctx.beginPath(); ctx.ellipse(s.x, s.y - 5 * S, s.r * 1.05, s.r * 0.5, 0, 0, TAU); ctx.fill(); }
    });
    // islote con Adrián
    ctx.fillStyle = '#3c5434'; ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.46, 70 * S, 16 * S, 0, 0, TAU); ctx.fill();
    if (!G.freed) drawMouse(W * 0.5, H * 0.46, 0.65 * S, t, -1);
    else { G.free = Math.min(1, G.free + dt * 0.35); const k = ease(G.free); drawMouse(W * 0.5 + (W * 0.15 - W * 0.5) * k * 0, H * 0.46 + (H * 0.83 - H * 0.46) * k, 0.65 * S, t, 1); }
    drawPierina(W * 0.3, H * 1.0, 0.55 * S, t, 0, false); drawFrog(W * 0.86, H * 0.97, 0.55 * S, t, talking());
    treasureSpot('Falafel', W * 0.12, H * 0.83);
    progressBar(G.round / 3, 'repite el camino de piedras');
    drawMsg(dt);
  }
};

// ===== CAPÍTULO 5 · dedicación (la vela) =====
const CH5 = {
  start() { G = { f: 0.85, time: 0, goal: 24, gust: 0, nextGust: 4, over: false }; setArp(false); setWind(0.06); setDrone(0); },
  tap() { if (G.over) return; G.f = Math.min(1.15, G.f + 0.17); burst(W / 2, H * 0.5, 4, '#ffcf7a', 70, 0.5, 2); },
  update(dt, t) {
    drawBg(satNow() * 0.6, true); drawAtmos(t, 0.4);
    if (!G.over) {
      G.time += dt; G.nextGust -= dt;
      if (G.nextGust <= 0) { G.gust = rnd(1.2, 2); G.nextGust = rnd(4, 6); setWind(0.14); }
      if (G.gust > 0) { G.gust -= dt; if (G.gust <= 0) setWind(0.05); }
      const decay = 0.14 + (G.gust > 0 ? 0.42 : 0) + G.time * 0.003;
      G.f -= decay * dt; if (G.f > 1) G.f -= dt * 0.6;
      if (G.f <= 0) { G.over = true; G.f = 0; msg('La vela se apagó… otra vez', 2.4); fail(); later(2600, () => this.start()); }
      if (G.time >= G.goal) { G.over = true; msg('La llama resistió'); setWind(0); later(2400, () => complete(5)); }
    }
    drawReina(W * 0.82, H * 0.62, 0.55 * S, t, 0.55 + (G.gust > 0 ? 0.35 : 0));
    if (G.gust > 0) for (let i = 0; i < 5; i++) { ctx.strokeStyle = 'rgba(220,230,255,.35)'; ctx.lineWidth = 2; const y = H * (0.36 + i * 0.05), x = W - ((t * 400 + i * 90) % (W + 200)); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x - 40, y - 8, x - 90, y); ctx.stroke(); }
    // vela
    const cx = W / 2, cy = H * 0.62;
    ctx.fillStyle = '#efe4cf'; ctx.fillRect(cx - 16 * S, cy - 80 * S, 32 * S, 90 * S);
    ctx.fillStyle = '#d8b46a'; ctx.fillRect(cx - 40 * S, cy + 8 * S, 80 * S, 10 * S); ctx.beginPath(); ctx.ellipse(cx, cy + 8 * S, 40 * S, 8 * S, 0, 0, TAU); ctx.fill();
    const f = clamp(G.f, 0, 1.15), lean = G.gust > 0 ? -0.5 : Math.sin(t * 7) * 0.08;
    if (f > 0) {
      const gl = ctx.createRadialGradient(cx, cy - 110 * S, 5, cx, cy - 110 * S, 180 * S * f); gl.addColorStop(0, `rgba(255,200,110,${0.45 * f})`); gl.addColorStop(1, 'rgba(255,200,110,0)');
      ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.translate(cx, cy - 80 * S); ctx.rotate(lean); const fh = (30 + 60 * f) * S, fw = (10 + 10 * f) * S;
      ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(0, -fh); ctx.bezierCurveTo(fw, -fh * 0.4, fw, 0, 0, 0); ctx.bezierCurveTo(-fw, 0, -fw, -fh * 0.4, 0, -fh); ctx.fill();
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.moveTo(0, -fh * 0.6); ctx.bezierCurveTo(fw * 0.45, -fh * 0.25, fw * 0.45, 0, 0, 0); ctx.bezierCurveTo(-fw * 0.45, 0, -fw * 0.45, -fh * 0.25, 0, -fh * 0.6); ctx.fill();
      ctx.restore();
    }
    drawPierina(W * 0.26, H * 1.02, 0.6 * S, t, 0, false);
    progressBar(G.time / G.goal, 'toca la pantalla seguido para que la llama no se apague');
    if (G.gust > 0) txt('¡Viene el viento! Toca más rápido', W / 2, H * 0.22 + safeTop(), F.titleI(21 * S), '#cfe0ff');
    drawMsg(dt);
  }
};

// ===== CAPÍTULO 6 · su risa =====
const CH6 = {
  start() { G = { px: W / 2, caught: 0, goal: 22, items: [], spawn: 0.5, time: 0, over: false, glow: 0, hat: false }; setArp(true); },
  tap(x) { G.px = x; },
  move(x) { G.px = x; },
  update(dt, t) {
    const sat = clamp(0.1 + G.caught / G.goal * 0.9, 0, 1);
    drawBg(sat, false); drawAtmos(t, sat);
    for (let i = 0; i < Math.floor(G.caught * 3); i++) { const a = (Math.sin(t * 2 + i) * 0.5 + 0.5); ctx.fillStyle = `rgba(255,245,210,${a})`; star((i * 97) % W, (i * 53) % (H * 0.35), 2.5 * S); }
    if (!G.over) {
      G.time += dt; G.spawn -= dt;
      if (G.spawn <= 0) { const bad = Math.random() < 0.28; G.items.push({ x: rnd(W * 0.1, W * 0.9), y: -30, v: rnd(150, 230) * S * (1 + G.time * 0.012), bad, hat: !bad && !G.hat && !save.found.includes('Gorrito de seda') && G.time > 12 && Math.random() < 0.3 }); if (G.items[G.items.length - 1].hat) G.hat = true; G.spawn = rnd(0.45, 0.8); }
    }
    const py = H * 0.86;
    G.items = G.items.filter(it => {
      it.y += it.v * dt; const x = it.x + Math.sin(it.y * 0.02) * 12;
      if (it.bad) { ctx.fillStyle = 'rgba(120,125,145,.9)'; [[-14, 0, 14], [0, -6, 17], [14, 0, 13]].forEach(([a, b, r]) => { ctx.beginPath(); ctx.arc(x + a * S, it.y + b * S, r * S, 0, TAU); ctx.fill(); }); }
      else if (it.hat) drawTreasure('Gorrito de seda', x, it.y, 0.9 * S, t);
      else { const gg = ctx.createRadialGradient(x - 5, it.y - 5, 2, x, it.y, 22 * S); gg.addColorStop(0, '#fffbe6'); gg.addColorStop(1, 'rgba(241,200,110,.85)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, it.y, 20 * S, 0, TAU); ctx.fill(); txt('ja', x, it.y + 6 * S, F.titleI(17 * S), '#6e1b2d', 'center', false); }
      if (!G.over && Math.abs(it.y - (py - 110 * S)) < 34 * S && Math.abs(x - G.px) < 50 * S) {
        if (it.bad) { G.caught = Math.max(0, G.caught - 2); thud(); burst(x, it.y, 14, '#8a8fa6', 120, 0.8, 3); }
        else if (it.hat) { if (!save.found.includes('Gorrito de seda')) { save.found.push('Gorrito de seda'); store(); toast('Tesoro encontrado: gorrito de seda (' + save.found.length + ' de ' + TREASURES.length + ')'); } burst(x, it.y, 24, '#e0a0c0', 150, 1, 3); }
        else { G.caught++; G.glow = 1; harp([74, 76, 78, 81][G.caught % 4], 0, 0.35); burst(x, it.y, 16, '#ffe7a0', 140, 0.9, 3); if (G.caught % 8 === 0) cheer();
          if (G.caught >= G.goal) { G.over = true; msg('El reino volvió a brillar'); later(2400, () => complete(6)); } }
        return false;
      }
      return it.y < H + 40;
    });
    G.glow = Math.max(0, G.glow - dt * 2);
    drawPierina(G.px, py + 60 * S, 0.5 * S, t, G.glow, false);
    progressBar(G.caught / G.goal, 'desliza para atrapar las risas, esquiva las nubes grises');
    drawMsg(dt);
  }
};

// ===== CAPÍTULO 7 · el final =====
function startFinal() {
  go('final7'); setArp(false); setDrone(0); setWind(0.05); FIN.reina = 1; FIN.all = 0;
  story([
    { who: '', t: 'Por fin, Pierina llegó al círculo de piedras, donde la Reina del Silencio guardaba todos los sonidos del reino.' },
    { who: 'La Reina del Silencio', t: '¿Vienes a pelear conmigo, princesa?' },
    { who: 'Pierina', t: 'No vine a pelear. Vine a escucharte.' },
    { who: '', t: 'Y Pierina se sentó a su lado, y la escuchó. Como escucha a todos. Con el corazón.' },
    { who: 'La Reina del Silencio', t: 'Nadie me había escuchado nunca… Gracias, princesa.', v: '21b_reina_final' }
  ], () => {
    show(null); FIN.release = true; celebration(true); later(1200, () => { FIN.all = 1; setDrone(1); setWind(0); }); later(6500, () => complete(7));
  });
}
const FIN = { reina: 1, all: 0, release: false };

// ---------------- recompensa: sonido, poema, carta ----------------
function complete(n) {
  clearLater(); if (!save.done.includes(n)) save.done.push(n); store();
  rewardN = n; go('restored'); setArp(true);
  const C = CHAPTERS[n - 1];
  later(1600, () => { if (C.end) voice(C.end, () => later(500, afterVoice)); else later(2600, afterVoice); });
}
let rewardN = 1;
function afterVoice() { const C = CHAPTERS[rewardN - 1]; if (C.poem != null) showPoem(C.poem, () => showEnvelope()); else showEnvelope(); }
function typeLines(els, i, done) {
  if (els[0] && !els[0].isConnected) return;
  if (i >= els.length) { done && done(); return; }
  els[i].classList.add('in'); later(1100, () => typeLines(els, i + 1, done));
}
function showPoem(k, next) {
  const P = POEMS[k], pp = $('pp');
  pp.innerHTML = ORN + `<h2>${P.title}</h2><div class="by">${P.by}</div>` + P.lines.map(([en, es]) => `<p class="fade">${en}</p>` + (es ? `<p class="tr fade">${es}</p>` : '')).join('') + `<button class="btn" id="pnext">${next ? 'Abrir tu carta' : 'Cerrar'}</button>`;
  show('parch'); pp.scrollTop = 0;
  later(800, () => typeLines([...pp.querySelectorAll('.fade')], 0, () => { const b = $('pnext'); if (b) b.classList.add('show'); }));
  $('pnext').onclick = () => { if (next) next(); else openMap(); };
}
function showEnvelope() { show('env'); }
$('env').addEventListener('click', () => { burst(W / 2, H * 0.5, 40, '#d4566e', 220, 1.2, 3); harp(74, 0, 0.4); harp(78, 0, 0.35); harp(81, 0, 0.3); showLetter(rewardN, false); });
function showLetter(n, again) {
  const L = LETTERS[n - 1], pp = $('pp');
  pp.innerHTML = ORN + `<h2>Carta ${n}</h2><div class="by">${CHAPTERS[n - 1].name}</div><p class="sal fade">${L.sal}</p>` + L.p.map(p => `<p class="fade">${p}</p>`).join('') +
    `<p class="sig fade">${L.sig.replace('\n', '<br>')}</p><button class="btn" id="lnext">${n === 7 && !again ? 'Continuar' : 'Volver al reino'}</button>`;
  show('parch'); pp.scrollTop = 0;
  later(600, () => typeLines([...pp.querySelectorAll('.fade')], 0, () => { const b = $('lnext'); if (b) b.classList.add('show'); }));
  $('lnext').onclick = () => { if (n === 7 && !again) epilogue(); else { if (!again) toast(CHAPTERS[n - 1].sound); openMap(); } };
}
function epilogue() {
  go('epi'); show(null); setArp(true);
  later(1500, () => voice('22_mensaje_final', () => later(800, () => voice('23_despedida_filomeno', () => later(1500, () => showAlbum(true))))));
}
function showAlbum(fromEnd) {
  const pp = $('pp'), ph = (window.PHOTOS || []);
  pp.innerHTML = ORN + `<h2>Nuestro álbum</h2><div class="by">desde el 15 · 12 · 23</div>` +
    (ph.length ? `<div class="ph">${ph.map(src => `<img src="${esc(src)}" alt="">`).join('')}</div>` : `<p style="text-align:center;font-style:italic">Aquí van a vivir nuestras fotos.</p>`) +
    `<p class="sig">Te amo, mi princesa</p><button class="btn show" id="anext">Volver al reino</button>`;
  show('parch'); pp.scrollTop = 0; $('anext').onclick = () => openMap();
}
function showBook() {
  const pp = $('pp');
  let h = ORN + `<h2>El libro del reino</h2><div class="by">cartas, poemas y tesoros</div>`;
  h += CHAPTERS.map((c, i) => `<button class="item ${save.done.includes(i + 1) ? '' : 'off'}" data-l="${i + 1}"><b>Carta ${i + 1}</b> · ${c.name}</button>`).join('');
  h += POEMS.map((p, i) => { const ch = CHAPTERS.findIndex(c => c.poem === i) + 1; return `<button class="item ${save.done.includes(ch) ? '' : 'off'}" data-p="${i}" data-c="${ch}"><b>Poema</b> · ${p.title}</button>`; }).join('');
  if (save.done.includes(7)) h += `<button class="item" data-a="1"><b>Nuestro álbum</b></button>`;
  h += `<p style="margin-top:14px"><b>Tesoros:</b> ${save.found.length ? save.found.map(esc).join(', ') : 'todavía ninguno'} (${save.found.length} de ${TREASURES.length})</p><button class="btn show" id="bclose">Cerrar</button>`;
  pp.innerHTML = h; show('parch'); pp.scrollTop = 0;
  pp.querySelectorAll('.item').forEach(b => b.onclick = () => {
    if (b.dataset.l) { const n = +b.dataset.l; if (save.done.includes(n)) { rewardN = n; showLetter(n, true); } else toast('Se abre al completar el capítulo ' + n); }
    if (b.dataset.p) { if (save.done.includes(+b.dataset.c)) showPoem(+b.dataset.p, null); else toast('Se abre al completar el capítulo ' + b.dataset.c); }
    if (b.dataset.a) showAlbum(false);
  });
  $('bclose').onclick = () => openMap();
}

// ---------------- mapa ilustrado ----------------
const NODES = [[0.3, 0.83], [0.66, 0.75], [0.36, 0.66], [0.7, 0.57], [0.34, 0.48], [0.66, 0.39], [0.5, 0.29]];
let idleT = 0, idlePlayed = false, pick = null;
function openMap() { clearLater(); go('map'); show(null); idleT = 0; setArp(save.done.length > 0); setDrone(0); setWind(save.done.length ? 0.02 : 0.05); }
function drawMap(t) {
  drawBg(satNow(), false); drawAtmos(t, 0.8);
  ctx.fillStyle = 'rgba(6,8,22,.42)'; ctx.fillRect(0, 0, W, H);
  const ty = 50 + safeTop();
  txt('Las Highlands', W / 2, ty, F.title(32 * S), '#f1dca0'); deco(W / 2, ty + 18 * S, 200 * S);
  txt('devuelve cada sonido al reino', W / 2, ty + 44 * S, F.bodyI(17 * S), '#f4ead6');
  // camino punteado
  ctx.setLineDash([4 * S, 7 * S]); ctx.strokeStyle = 'rgba(241,220,160,.7)'; ctx.lineWidth = 2 * S; ctx.beginPath();
  NODES.forEach(([a, b], i) => { const x = W * a, y = H * b; if (!i) ctx.moveTo(x, y); else { const [pa, pb] = NODES[i - 1]; ctx.quadraticCurveTo(W * (pa + a) / 2 + (i % 2 ? 40 : -40) * S, H * (pb + b) / 2, x, y); } }); ctx.stroke(); ctx.setLineDash([]);
  NODES.forEach(([a, b], i) => {
    const n = i + 1, x = W * a, y = H * b, done = save.done.includes(n), open = unlocked(n), r = 26 * S;
    if (open && !done) { const p = Math.sin(t * 3) * 0.5 + 0.5; ctx.fillStyle = `rgba(241,220,160,${0.15 + p * 0.25})`; ctx.beginPath(); ctx.arc(x, y, r + 10 * S + p * 4 * S, 0, TAU); ctx.fill(); }
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r); if (open) { g.addColorStop(0, '#fff2c4'); g.addColorStop(0.6, '#d8ac4f'); g.addColorStop(1, '#7a5418'); } else { g.addColorStop(0, '#8b8fa6'); g.addColorStop(1, '#3a3e56'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = open ? '#fff2c4' : '#6a6e86'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r - 4 * S, 0, TAU); ctx.stroke();
    if (done) { ctx.fillStyle = '#6e1b2d'; heart(x, y + 4 * S, 10 * S); } else txt(String(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i]), x, y + 6 * S, F.title(17 * S), open ? '#3a2414' : '#c5c8d8', 'center', false);
    const left = a > 0.5; ctx.globalAlpha = open ? 1 : 0.55;
    txt(CHAPTERS[i].name, x + (left ? -r - 10 * S : r + 10 * S), y - 2 * S, F.titleI(15 * S), '#f4ead6', left ? 'right' : 'left');
    txt(open ? (done ? 'completado' : CHAPTERS[i].sub) : 'aún en silencio', x + (left ? -r - 10 * S : r + 10 * S), y + 16 * S, F.bodyI(13 * S), '#d8c9a8', left ? 'right' : 'left');
    ctx.globalAlpha = 1;
  });
  // libro y tesoro
  const bx = W - 40 * S, by = H - 56 * S - 10;
  ctx.fillStyle = '#6e1b2d'; ctx.fillRect(bx - 18 * S, by - 22 * S, 36 * S, 44 * S); ctx.strokeStyle = '#d8b46a'; ctx.lineWidth = 1.5; ctx.strokeRect(bx - 14 * S, by - 18 * S, 28 * S, 36 * S);
  ctx.fillStyle = '#d8b46a'; star(bx, by, 6 * S);
  txt('el libro', bx, by + 40 * S, F.bodyI(13 * S), '#f4ead6');
  book = { x: bx, y: by, r: 40 * S };
  if (!save.found.includes('Hortensias')) { hortensia(W * 0.1, H * 0.95, 1.1 * S, t, false); hotspots = [{ x: W * 0.1, y: H * 0.95, r: 40 * S, name: 'Hortensias' }]; } else { hortensia(W * 0.1, H * 0.95, 1.1 * S, t, true); hotspots = []; }
  idleT += 1 / 60; if (idleT > 35 && !idlePlayed) { idlePlayed = true; voice('10_esperando'); }
}
let book = null;
function mapTap(x, y) {
  idleT = 0;
  if (book && Math.hypot(x - book.x, y - book.y) < book.r) { harp(69, 0, 0.3); showBook(); return; }
  if (tryTreasure(x, y)) return;
  NODES.forEach(([a, b], i) => {
    const n = i + 1; if (Math.hypot(x - W * a, y - H * b) > 36 * S) return;
    if (!unlocked(n)) { toast('Primero devuelve el sonido anterior'); thud(); return; }
    harp(62, 0, 0.3); harp(69, 0, 0.25); enterChapter(n);
  });
}

// ---------------- entradas a capítulos ----------------
const GAMES = { 1: CH1, 2: CH2, 3: CH3, 4: CH4, 5: CH5, 6: CH6 };
let introStep = 0, curN = 1;
const INTROS = {
  2: [{ who: 'Filomeno', t: '¡Croac! En el jardín del castillo, todos necesitan a alguien que los cuide. Y nadie cuida como tú.' },
      { who: '', t: 'Elige abajo lo que cada uno necesita, y tócalo a él para dárselo. No dejes que nadie espere demasiado.' }],
  3: [{ who: 'Filomeno', t: 'Croac… en el pueblo, la gente ya no puede hablar con nadie. Solo tú sabes escuchar así.' },
      { who: '', t: 'Escucha a cada uno y elige la respuesta que le hace sentir escuchado.' }],
  4: [{ who: 'Filomeno', t: '¡Croac, croac! ¡Adrián quedó atrapado en el islote del lago! Se metió en problemas, como siempre…' },
      { who: '', t: 'Las piedras mágicas brillan en un orden. Recuérdalo y tócalas igual para abrirle el camino.' }],
  5: [{ who: 'La Reina del Silencio', t: '¿Todavía lo intentas? Nadie es tan constante… ¿o sí?', v: '21_reina_prueba' },
      { who: '', t: 'La Reina quiere apagar la vela del hogar con su viento. Toca la pantalla para mantener viva la llama hasta el final. Cuando venga el viento, ¡toca más rápido!' }],
  6: [{ who: 'Filomeno', t: '¡Croac! El reino está gris otra vez. Solo tu risa le devuelve el color y las estrellas.' },
      { who: '', t: 'Desliza el dedo para mover a Pierina y atrapar las risas doradas. Esquiva las nubes grises.' }]
};
function enterChapter(n) {
  curN = n;
  if (n === 1) {
    if (!save.intro) { go('intro'); introStep = 0;
      story([{ who: '', t: 'Una noche, en las Highlands, apareció la Reina del Silencio…', set: () => introStep = 0 },
        { who: 'La Reina del Silencio', t: '…y se robó todos los sonidos del reino.', v: '20_reina_aparece' },
        { who: '', t: 'Los pájaros dejaron de cantar. Las gaitas callaron. Nadie podía escucharse.' },
        { who: 'Filomeno', t: '¡Croac! Soy Filomeno. Solo tú puedes devolverle los sonidos al reino, princesa.', v: '02_filomeno_presenta', set: () => introStep = 3 }],
        () => { save.intro = true; store(); card(1); });
    } else card(1);
    return;
  }
  if (n === 7) { go('card'); say('Capítulo VII · ' + CHAPTERS[6].name, 'Solo queda un lugar donde reina el silencio: el círculo de piedras. Es hora de terminar la aventura.', () => startFinal()); return; }
  go('card'); story(INTROS[n], () => play(n));
}
function card(n) { go('card'); say('Capítulo I · Su voz', 'Las cuerdas del arpa de las Highlands se quedaron mudas. Toca cada nota cuando llegue al anillo dorado… y deja que tu voz despierte el reino.', () => play(1)); }
function play(n) { show(null); clearLater(); GAMES[n].start(); go('ch'); curN = n; }

// ---------------- portada ----------------
let titleBtn = null;
function drawTitle(t) {
  drawBg(satNow() + 0.3, false); drawAtmos(t, 0.8);
  drawPierina(W * 0.5, H * 1.04, 0.9 * S, t, 0, false);
  const fin = ease(sceneT / 1.6); ctx.globalAlpha = fin;
  const tg = ctx.createLinearGradient(0, 0, 0, H * 0.42); tg.addColorStop(0, 'rgba(6,8,22,.75)'); tg.addColorStop(1, 'rgba(6,8,22,0)'); ctx.fillStyle = tg; ctx.fillRect(0, 0, W, H * 0.42);
  const ty = H * 0.1 + safeTop();
  txt('Pierina', W / 2, ty, F.script(54 * S), '#f1dca0');
  deco(W / 2, ty + 20 * S, 230 * S);
  txt('MI PRINCESA,', W / 2, ty + 66 * S, F.title(Math.min(38 * S, W / 10)), '#f4ead6');
  txt('MI CHIQUITA', W / 2, ty + 108 * S, F.title(Math.min(38 * S, W / 10)), '#f4ead6');
  txt(`${DAYS} días juntos`, W / 2, ty + 146 * S, F.titleI(19 * S), '#f1dca0');
  txt('desde el 15 · 12 · 23', W / 2, ty + 168 * S, F.sc(13 * S), '#d8c9a8');
  if (isAnniv || isBday) { txt(isAnniv ? 'Feliz aniversario, mi amor' : 'Feliz cumpleaños, mi princesa', W / 2, ty + 198 * S, F.script(32 * S), '#ffd98a');
    if (Math.random() < 0.35) burst(rnd(0, W), rnd(0, H * 0.4), 3, isBday ? ['#ff9ab3', '#9ad0ff', '#ffe08a'][Math.floor(rnd(0, 3))] : '#ffe7a0', 60, 1.5, 3); }
  const bw = 220 * S, bh = 52 * S, bx = (W - bw) / 2, by = H * 0.53;
  ctx.globalAlpha = ease((sceneT - 1.2) / 1);
  const bg = ctx.createLinearGradient(0, by, 0, by + bh); bg.addColorStop(0, '#7d2236'); bg.addColorStop(1, '#561322');
  ctx.fillStyle = bg; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = '#d8b46a'; ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, bh); ctx.strokeRect(bx - 4, by - 4, bw + 8, bh + 8);
  txt(save.intro ? 'CONTINUAR' : 'COMENZAR', W / 2, by + bh / 2 + 5 * S, F.sc(16 * S), '#f4ead6', 'center', false);
  ctx.globalAlpha = 1; titleBtn = { x: bx, y: by, w: bw, h: bh };
}

// ---------------- bucle ----------------
function safeTop() { return 20; }
function heart(x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.35);
  ctx.bezierCurveTo(x - s * 1.2, y - s * 0.5, x - s * 0.4, y - s * 1.2, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.4, y - s * 1.2, x + s * 1.2, y - s * 0.5, x, y + s * 0.35); ctx.fill();
}
function celebration(big) {
  if (!ac) return; const tt = ac.currentTime + 0.1, spb = 60 / 96;
  PHRASES[2].notes.forEach(([b, m]) => harp(m, tt + b * spb, 0.45));
  for (let i = 0; i < 16; i++) drum(tt + i * spb, i % 4 ? 0.25 : 0.5);
  if (big) PHRASES[1].notes.forEach(([b, m]) => harp(m - 12, tt + 16 * spb + b * spb * 1.1, 0.35));
}
function frame() {
  const nowS = performance.now() / 1000, dt = Math.min(0.05, nowS - last); last = nowS; sceneT += dt; const t = nowS;
  arpTick(); ctx.clearRect(0, 0, W, H); if (scene !== 'map') hotspots = [];
  if (scene === 'tap' || scene === 'dedic') {
    drawBg(0, true); drawAtmos(t, 0.5); ctx.fillStyle = 'rgba(4,5,16,.55)'; ctx.fillRect(0, 0, W, H);
    if (scene === 'tap') {
      ctx.globalAlpha = 0.6 + Math.sin(t * 2) * 0.3; txt('toca para comenzar', W / 2, H * 0.56, F.bodyI(22 * S), '#f1dca0');
      ctx.globalAlpha = 1; ctx.fillStyle = '#c4455d'; heart(W / 2, H * 0.48, 14 * S * (1 + Math.sin(t * 3) * 0.06));
      txt('con sonido, por favor', W / 2, H * 0.6, F.sc(12 * S), 'rgba(244,234,214,.6)');
    } else {
      const a = ease(sceneT / 2) * (1 - ease((sceneT - 8.5) / 1.5)); ctx.globalAlpha = a;
      txt('Para', W / 2, H * 0.4, F.bodyI(22 * S), '#f4ead6');
      txt('Pierina', W / 2, H * 0.4 + 58 * S, F.script(64 * S), '#f1dca0');
      txt('con todo mi amor', W / 2, H * 0.4 + 100 * S, F.bodyI(22 * S), '#f4ead6');
      deco(W / 2, H * 0.4 + 128 * S, 160 * S); ctx.globalAlpha = 1;
      if (sceneT > 10) go('title');
    }
  } else if (scene === 'title') drawTitle(t);
  else if (scene === 'map') drawMap(t);
  else if (scene === 'intro' || scene === 'card') {
    const night = scene === 'intro' && introStep < 3;
    drawBg(satNow(), night); drawAtmos(t, night ? 0.4 : 0.7);
    if (scene === 'intro' && introStep < 3) drawReina(W * 0.5, H * 0.86, 0.95 * S, t, ease(sceneT / 2));
    else if (curN === 5) drawReina(W * 0.5, H * 0.86, 0.85 * S, t, ease(sceneT / 1.5));
    else { drawPierina(W * 0.32, H * 0.86, 0.72 * S, t, 0, false); drawFrog(W * 0.74, H * 0.84, 0.85 * S, t, talking()); if (curN === 4) drawMouse(W * 0.7, H * 0.66, 0.5 * S, t, -1); }
  } else if (scene === 'ch') GAMES[curN].update(dt, t);
  else if (scene === 'final7') {
    drawBg(FIN.all ? 1 : satNow(), !FIN.all); drawAtmos(t, 1);
    drawReina(W * 0.66, H * 0.84, 0.75 * S, t, FIN.release ? Math.max(0.35, 1 - sceneT * 0.02) : 1);
    drawPierina(W * 0.3, H * 0.92, 0.68 * S, t, 0, false);
    if (FIN.release && Math.random() < 0.6) burst(W * 0.66, H * 0.55, 3, ['#ffe7a0', '#f6c0d0', '#b8d0ff'][Math.floor(rnd(0, 3))], 240, 2, 3.5);
  } else if (scene === 'restored' || scene === 'epi') {
    drawBg(Math.max(satNow(), 0.6), false); drawAtmos(t, 1);
    drawPierina(W * 0.5, H * 1.0, 0.95 * S, t, Math.sin(t * 6) > 0 ? 0.5 : 0.08, false);
    drawFrog(W * 0.84, H * 0.97, 0.62 * S, t, talking());
    if (save.done.includes(4)) drawMouse(W * 0.16, H * 0.97, 0.55 * S, t, 1);
    if (Math.random() < 0.25) burst(rnd(0, W), rnd(H * 0.1, H * 0.5), 4, '#ffe7a0', 50, 1.6, 3);
    ctx.globalAlpha = ease(sceneT / 1.5);
    if (scene === 'restored') { txt(CHAPTERS[rewardN - 1].sound, W / 2, H * 0.2 + safeTop(), F.title(26 * S), '#f1dca0'); deco(W / 2, H * 0.2 + safeTop() + 18 * S, 180 * S);
      txt('gracias a ti', W / 2, H * 0.2 + safeTop() + 46 * S, F.bodyI(20 * S), '#f4ead6'); }
    else { txt('Te amo,', W / 2, H * 0.17 + safeTop(), F.bodyI(26 * S), '#f4ead6'); txt('mi princesa', W / 2, H * 0.17 + safeTop() + 56 * S, F.script(56 * S), '#f1dca0'); deco(W / 2, H * 0.17 + safeTop() + 80 * S, 200 * S); }
    ctx.globalAlpha = 1;
  }
  drawParts(dt); finish(t);
  requestAnimationFrame(frame);
}

// ---------------- entrada táctil ----------------
let dragging = false;
cv.addEventListener('pointerdown', e => {
  const x = e.clientX, y = e.clientY; dragging = true;
  if (scene === 'tap') { initAudio(); go('dedic'); later(1500, () => voice('01_bienvenida')); return; }
  if (scene === 'dedic' && sceneT > 2.5) { go('title'); return; }
  if (scene === 'title' && titleBtn && sceneT > 1.2 && x > titleBtn.x - 10 && x < titleBtn.x + titleBtn.w + 10 && y > titleBtn.y - 10 && y < titleBtn.y + titleBtn.h + 10) { harp(62, 0, 0.3); harp(69, 0, 0.25); openMap(); return; }
  if (scene === 'map') { mapTap(x, y); return; }
  if (scene === 'ch') { if (!tryTreasure(x, y)) GAMES[curN].tap(x, y); return; }
});
cv.addEventListener('pointermove', e => { if (dragging && scene === 'ch' && GAMES[curN].move) GAMES[curN].move(e.clientX); });
window.addEventListener('pointerup', () => { dragging = false; });

function boot() { resize(); makeGrain(); requestAnimationFrame(frame); }
if (document.fonts && document.fonts.load) Promise.race([Promise.all([document.fonts.load('700 20px "Playfair Display"'), document.fonts.load('20px "Pinyon Script"'), document.fonts.load('20px "EB Garamond"'), document.fonts.load('20px "Playfair Display SC"')]), new Promise(r => setTimeout(r, 1500))]).then(boot);
else boot();
}
