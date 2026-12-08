// Hamnavaz instrument surface.
import { GrandPiano } from './engine/piano.mjs';
import { Player } from './engine/player.mjs';
import { PATTERNS, METERS, planBars } from './engine/arranger.mjs';
import { parseChord, parseProgression, formatProgression, QUALITY_MENU, KEY_PROGRESSIONS, keyProgression, diatonic, voice, bassNote } from './engine/theory.mjs';
import * as S from './engine/score.mjs';
import { buildMidi } from './engine/midi.mjs';
import { zipStore } from './engine/zip.mjs';
import * as Listen from './engine/listen.mjs';

const $ = id => document.getElementById(id);
const fa = n => Number(n).toLocaleString('fa-IR');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------------ state
// The key keeps the academy gate's per-student rewrite working ('hamnavaz-score-v1' -> per user).
const STORE = 'hamnavaz-score-v1';
let uid = 0;
const bid = () => 'b' + (++uid) + Math.random().toString(36).slice(2, 6);
const DEFAULT = {
  v: 3, blocks: [{ chord: 'Am', bars: 1 }, { chord: 'Am', bars: 1 }, { chord: 'F', bars: 1 }, { chord: 'E7', bars: 1 }],
  score: S.fromText('E4:e F4:e A4:q. G4:e F4:q E4:h R:q E4:e D4:e C4:q D4:q E4:h R:h'),
  pattern: 'ballad', meter: '4/4', bpm: 74, sub: 'auto', dynamics: 'medium', pedal: 'on', room: 'close', volume: 80,
  loop: true, click: false, pnoise: true, source: 'chords', scoreWithChords: true, tonic: 'A', mode: 'minor', prog: 'pop',
  sel: 0, dur: 'q', dot: false, acc: 0, tab: 'chords',
  practice: { range: false, from: 0, to: 0, ramp: false, startPct: 70, step: 4, every: 2, countIn: false },
};
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (raw && raw.v === 3 && Array.isArray(raw.blocks)) {
      const st = { ...DEFAULT, ...raw };
      st.blocks = st.blocks.filter(b => parseChord(b.chord)).map(b => ({ chord: b.chord, bars: Math.max(1, Math.min(8, b.bars | 0 || 1)) }));
      if (!st.score?.notes) st.score = DEFAULT.score;
      if (!PATTERNS[st.pattern]) st.pattern = 'ballad';
      if (!METERS[st.meter]) st.meter = '4/4';
      st.practice = { ...DEFAULT.practice, ...(raw.practice || {}) };
      return st;
    }
  } catch { /* private mode or bad data: start fresh */ }
  return structuredClone(DEFAULT);
}
const state = load();
state.blocks = state.blocks.map(b => ({ id: bid(), ...b }));
let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 150);
}
function saveNow() {
  try {
    const { blocks, ...rest } = state;
    localStorage.setItem(STORE, JSON.stringify({ ...rest, blocks: blocks.map(b => ({ chord: b.chord, bars: b.bars })) }));
  } catch { /* storage unavailable: edits still live for this visit */ }
}
addEventListener('pagehide', saveNow);

// ------------------------------------------------------------------ audio
let ctx, piano, player, master, roomSend, limiter, manifest, loadPromise, loaded = false;
const loadEl = $('load');
function setLoad(p, text) {
  loadEl.querySelector('i').style.setProperty('--p', p);
  loadEl.querySelector('span').textContent = text;
}
function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  ctx = new AC({ latencyHint: 'playback' });
  limiter = ctx.createDynamicsCompressor(); // safety only: never reached at normal levels
  limiter.threshold.value = -2; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.12;
  limiter.connect(ctx.destination);
  master = ctx.createGain(); master.connect(limiter);
  roomSend = makeRoom(ctx, master);
  applyVolume();
}
function makeRoom(c, out) {
  // A small, short room (0.6 s), off by default. Synthetic, and labelled as such.
  const len = Math.floor(0.6 * c.sampleRate), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let seed = 977 + ch * 131, lp = 0;
    for (let i = Math.floor(0.008 * c.sampleRate); i < len; i++) {
      seed = (seed * 16807) % 2147483647; const w = seed / 2147483647 * 2 - 1;
      lp += 0.35 * (w - lp);
      d[i] = lp * Math.exp(-i / c.sampleRate * 9);
    }
  }
  const conv = c.createConvolver(); conv.buffer = ir;
  const wet = c.createGain(); wet.gain.value = 0;
  conv.connect(wet); wet.connect(out);
  return { input: conv, wet };
}
function applyVolume() {
  if (!master) return;
  master.gain.setTargetAtTime((state.volume / 100) * 1.15, ctx.currentTime, 0.03);
  roomSend.wet.gain.setTargetAtTime(state.room === 'room' ? 0.16 : 0, ctx.currentTime, 0.05);
}
// Pack: uint32 LE header length, JSON {file: [offset, length]}, then the files' bytes.
function packSource(packs, get) {
  const where = new Map(), loading = new Map();
  for (const p of packs) for (const f of p.files) where.set(f, p.name);
  const open = name => {
    if (!loading.has(name)) loading.set(name, get(name).then(r => r.arrayBuffer()).then(buf => {
      const n = new DataView(buf).getUint32(0, true);
      const index = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
      return { buf, index, start: 4 + n };
    }));
    return loading.get(name);
  };
  return async f => {
    const name = where.get(f);
    if (!name) throw new Error('sample ' + f + ' not packed');
    const { buf, index, start } = await open(name);
    const [off, len] = index[f];
    return buf.slice(start + off, start + off + len);
  };
}
async function startLoading() {
  initAudio();
  try {
    const gated = window.HamnavazAssets;
    if (gated) {
      // Academy portal: the server checks the account, then sends the samples packed in a few files.
      manifest = await (await gated.fetch('manifest.json')).json();
      piano = new GrandPiano(ctx, { manifest, source: packSource(manifest.packs, name => gated.fetch(name)) });
    } else {
      manifest = await (await fetch('./samples/manifest.json')).json();
      piano = new GrandPiano(ctx, { base: './samples/', manifest });
    }
    piano.out.connect(master); piano.out.connect(roomSend.input);
    piano.pedalNoise = state.pnoise ? 1 : 0;
    player = new Player(piano, () => playState(), onVisual);
    player.onPass = onPass;
    await piano.fetchAll(p => setLoad(p, 'آماده‌سازی پیانو ' + fa(Math.round(p * 100)) + '٪'));
    await piano.prepare(player.allEvents(playState()));
    loaded = true;
    setLoad(1, 'پیانو آماده است');
    loadEl.classList.add('done');
    setTimeout(() => { if (!playing) loadEl.querySelector('span').textContent = ''; }, 2500);
  } catch (e) {
    setLoad(0, 'بارگیری صدای پیانو نشد؛ صفحه را دوباره باز کن.');
    throw e;
  }
}
loadPromise = startLoading();
loadPromise.catch(() => {});

function playState() {
  const pr = state.practice;
  return {
    blocks: state.blocks, score: state.score, meter: state.meter, bpm: ramp.on ? ramp.bpm : state.bpm, sub: state.sub, pattern: state.pattern,
    dynamics: state.dynamics, pedal: state.pedal, loop: state.loop || pr.ramp, click: state.click,
    source: state.source === 'chords' ? 'chords' : 'score', scoreWithChords: state.source === 'both',
    range: pr.range ? practiceBars() : null, countIn: pr.countIn,
  };
}
// The practice range is chosen in blocks; the player counts bars.
function practiceBars() {
  const pr = state.practice, n = state.blocks.length;
  if (!n) return null;
  const a = Math.min(pr.from, pr.to, n - 1), b = Math.min(Math.max(pr.from, pr.to), n - 1);
  let bar = 0, from = 0, to = 0;
  state.blocks.forEach((blk, i) => { if (i === a) from = bar; bar += blk.bars; if (i === b) to = bar - 1; });
  return { from, to };
}
// Gradual speed-up: starts at startPct of the dock tempo and climbs by `step` every `every` passes.
const ramp = { on: false, bpm: 0, pass: 0 };
function rampReset() {
  const pr = state.practice;
  ramp.on = pr.ramp; ramp.pass = 0;
  ramp.bpm = Math.max(30, Math.round(state.bpm * pr.startPct / 100));
  renderPracticeStatus();
}
function onPass(pass) {
  ramp.pass = pass;
  const pr = state.practice;
  if (ramp.on && pass % pr.every === 0 && ramp.bpm < state.bpm) ramp.bpm = Math.min(state.bpm, ramp.bpm + pr.step);
  renderPracticeStatus();
}
function unlock() {
  initAudio();
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
  if (ctx.state !== 'running') ctx.resume();
}

// ------------------------------------------------------------------ transport
let playing = false, starting = false;
const playBtn = $('play');
async function togglePlay() {
  if (playing || starting) { stop(); return; }
  unlock();
  if (state.source !== 'chords' && !state.score.notes.some(n => !n.rest)) { openTab('score'); hint('score-hint', 'اول یک نت روی حامل بگذار.'); return; }
  if (state.source !== 'melody' && !state.blocks.length) { openTab('chords'); hint('grid-hint', 'اول یک آکورد اضافه کن.'); return; }
  starting = true; playBtn.classList.add('busy'); playBtn.setAttribute('aria-label', 'توقف');
  try {
    await loadPromise;
    if (!starting) return;
    if (ctx.state !== 'running') await ctx.resume();
    rampReset();
    await player.start();
    playing = true;
    playBtn.classList.add('on');
  } catch {
    setLoad(0, 'پخش شروع نشد؛ دوباره Play را بزن.');
  } finally {
    starting = false; playBtn.classList.remove('busy');
    if (!playing) playBtn.setAttribute('aria-label', 'پخش');
  }
}
function stop() {
  starting = false;
  if (player) player.stop();
  playing = false;
  playBtn.classList.remove('on'); playBtn.setAttribute('aria-label', 'پخش');
  visQ.length = 0; lights.length = 0;
  clearPlayingMarks();
  renderPracticeStatus();
}
playBtn.addEventListener('click', togglePlay);
document.addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.repeat || e.target.closest('input,textarea,select,button,summary,audio,[contenteditable]')) return;
  e.preventDefault(); togglePlay();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saveNow(); if (playing) stop(); }
});

// ------------------------------------------------------------------ visuals while playing
const visQ = [], lights = [];
function onVisual(v) {
  if (v.ended) { stop(); return; }
  visQ.push(v);
  if (v.notes) for (const n of v.notes) lights.push({ at: v.at + n.t, until: v.at + n.t + Math.min(n.dur, 0.45), midi: n.midi });
  if (visQ.length > 12) visQ.splice(0, visQ.length - 12);
}
let lastBeatKey = '';
function frame() {
  requestAnimationFrame(frame);
  if (!playing || !ctx) return;
  const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  while (visQ.length > 1 && visQ[1].at <= t) visQ.shift();
  const v = visQ[0];
  if (!v || v.at > t) return;
  const frac = Math.min(1, (t - v.at) / v.seconds);
  const beat = Math.min(v.counts - 1, Math.floor(frac * v.counts));
  const key = v.at + ':' + beat;
  if (key !== lastBeatKey) {
    lastBeatKey = key;
    $('now').textContent = v.label || '—';
    $('next').textContent = v.next || '—';
    $('phrase').textContent = v.role === 'answer' ? 'پاسخ' : v.role === 'statement' ? 'پرسش' : '';
    drawBeats(v.meter, beat);
    markPlaying(v.blockIndex);
  }
  $('barprog').style.width = (frac * 100) + '%';
  const blk = gridEl.querySelector('.block.playing .prog');
  if (blk) blk.style.width = (((v.barInBlock || 0) + frac) / (v.blockBars || 1) * 100) + '%';
  // melody highlight
  if (v.melody?.length) {
    const rel = t - v.at;
    const m = v.melody.find(x => rel >= x.t && rel < x.end);
    setStaffPlay(m ? m.index : -1);
  }
  // keys
  if (!reduced) {
    const on = new Set();
    for (const l of lights) if (l.at <= t && l.until > t) on.add(l.midi);
    while (lights.length && lights[0].until < t - 1) lights.shift();
    for (const [m, el] of keyEls) el.classList.toggle(el.dataset.b ? 'bkey-lit' : 'key-lit', on.has(m));
  }
}
requestAnimationFrame(frame);
function clearPlayingMarks() {
  gridEl.querySelectorAll('.block.playing').forEach(b => { b.classList.remove('playing'); const p = b.querySelector('.prog'); if (p) p.style.width = '0'; });
  for (const [, el] of keyEls) el.classList.remove('key-lit', 'bkey-lit');
  setStaffPlay(-1);
  $('barprog').style.width = '0';
  drawBeats(state.meter, -1);
  $('phrase').textContent = '';
  showIdleMonitor();
}
function markPlaying(blockIndex) {
  gridEl.querySelectorAll('.block[data-i]').forEach(b => {
    const on = Number(b.dataset.i) === blockIndex;
    if (b.classList.contains('playing') && !on) { const p = b.querySelector('.prog'); if (p) p.style.width = '0'; }
    b.classList.toggle('playing', on);
  });
}
function drawBeats(meter, active) {
  const m = METERS[meter];
  const el = $('beats');
  if (el.childElementCount !== m.counts || el.dataset.m !== meter) {
    el.replaceChildren(...Array.from({ length: m.counts }, (_, i) => {
      const d = document.createElement('i');
      const strong = i === 0 || (m.compound && i % 3 === 0);
      if (strong) d.classList.add('strong');
      if (m.compound && i % 3 === 0 && i) d.classList.add('gap');
      return d;
    }));
    el.dataset.m = meter;
  }
  [...el.children].forEach((d, i) => d.classList.toggle('on', i === active));
}
function showIdleMonitor() {
  const b = state.blocks;
  $('now').textContent = b[0]?.chord || '—';
  $('next').textContent = (b[0]?.bars > 1 ? b[0] : b[1] || b[0])?.chord || '—';
}

// keyboard in the picture
const keyEls = new Map();
(function drawPiano() {
  const W = $('keys-w'), B = $('keys-b'), NS = 'http://www.w3.org/2000/svg';
  const lo = 33, hi = 96, whites = [];
  for (let m = lo; m <= hi; m++) if (![1, 3, 6, 8, 10].includes(m % 12)) whites.push(m);
  const x0 = 34, w = 932 / whites.length;
  whites.forEach((m, i) => {
    const r = document.createElementNS(NS, 'rect');
    Object.entries({ x: x0 + i * w + 0.4, y: 316, width: w - 0.8, height: 66, rx: 2, fill: 'url(#g-ivory)', stroke: '#8d7a69', 'stroke-width': .5 }).forEach(([k, v]) => r.setAttribute(k, v));
    W.append(r); keyEls.set(m, r);
  });
  for (let m = lo; m <= hi; m++) if ([1, 3, 6, 8, 10].includes(m % 12)) {
    const i = whites.indexOf(m - 1);
    const r = document.createElementNS(NS, 'rect');
    Object.entries({ x: x0 + (i + 1) * w - w * 0.3, y: 316, width: w * 0.6, height: 41, rx: 1.5, fill: 'url(#g-ebony)', stroke: '#000', 'stroke-width': .6 }).forEach(([k, v]) => r.setAttribute(k, v));
    r.dataset.b = '1';
    B.append(r); keyEls.set(m, r);
  }
  const st = $('strings'), dm = $('dampers');
  for (let i = 0; i < 120; i++) {
    const x1 = 60 + i * 7.4, x2 = 92 + i * 6.6;
    const l = document.createElementNS(NS, 'line');
    Object.entries({ x1, y1: 290, x2: Math.min(x2, 900), y2: 238 }).forEach(([k, v]) => l.setAttribute(k, v));
    st.append(l);
  }
  for (let i = 0; i < 64; i++) {
    const r = document.createElementNS(NS, 'rect');
    Object.entries({ x: 58 + i * 13.9, y: 277, width: 9, height: 8, rx: 1 }).forEach(([k, v]) => r.setAttribute(k, v));
    dm.append(r);
  }
})();

// ------------------------------------------------------------------ tabs
const tabs = ['chords', 'score', 'style'];
function openTab(name, focus = false) {
  state.tab = name;
  for (const t of tabs) {
    const b = $('t-' + t), on = t === name;
    b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
    $('p-' + t).hidden = !on;
    if (on && focus) b.focus();
  }
  if (name === 'score') renderStaff(true);
  save();
}
tabs.forEach((t, i) => {
  const b = $('t-' + t);
  b.addEventListener('click', () => openTab(t));
  b.addEventListener('keydown', e => {
    const d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    if (d) { e.preventDefault(); openTab(tabs[(i + d + 3) % 3], true); }
  });
});

function hint(id, text) { $(id).textContent = text; }

// ------------------------------------------------------------------ chord grid
const gridEl = $('grid');
const undoStack = [];
const snapshot = () => JSON.stringify({ blocks: state.blocks.map(({ chord, bars, id }) => ({ chord, bars, id })), sel: state.sel });
function commit(mutator, message) {
  undoStack.push(snapshot());
  if (undoStack.length > 60) undoStack.shift();
  mutator();
  afterChordChange(message);
}
function afterChordChange(message) {
  state.sel = Math.min(state.sel, state.blocks.length - 1);
  renderGrid();
  renderEditor();
  if (message) hint('grid-hint', message);
  $('undo').disabled = !undoStack.length;
  renderPractice();
  if (!playing) showIdleMonitor();
  if (player && (playing || starting)) player.replan();
  save();
}
$('undo').addEventListener('click', () => {
  const s = undoStack.pop();
  if (!s) return;
  const o = JSON.parse(s);
  state.blocks = o.blocks; state.sel = o.sel;
  moveMode = false;
  afterChordChange('آخرین تغییر برگشت.');
});

let moveMode = false;
function renderGrid() {
  const before = new Map([...gridEl.querySelectorAll('.block[data-id]')].map(el => [el.dataset.id, el.getBoundingClientRect()]));
  const playingIndex = Number(gridEl.querySelector('.block.playing')?.dataset.i ?? -1);
  const items = state.blocks.map((b, i) => {
    const el = document.createElement('div');
    el.className = 'block' + (i === state.sel ? ' sel' : '') + (moveMode && i === state.sel ? ' src' : '') + (i === playingIndex && playing ? ' playing' : '');
    el.dataset.i = i; el.dataset.id = b.id;
    el.setAttribute('role', 'listitem');
    el.tabIndex = 0;
    el.setAttribute('aria-label', `خانهٔ ${fa(i + 1)}: ${b.chord}، ${fa(b.bars)} میزان` + (i === 0 ? '، شروع پخش' : ''));
    el.innerHTML = `<span class="ix">${i + 1}</span><span class="ch"></span><span class="bars">${fa(b.bars)} میزان</span>${i === 0 ? '<span class="start">شروع ▸</span>' : ''}<i class="prog"></i>`;
    el.querySelector('.ch').textContent = b.chord;
    return el;
  });
  const slots = Math.max(6, Math.ceil((state.blocks.length + 1) / 3) * 3);
  for (let i = state.blocks.length; i < Math.min(slots, 16); i++) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'block empty';
    el.dataset.empty = i;
    el.setAttribute('aria-label', `خانهٔ خالی ${fa(i + 1)}: افزودن آکورد`);
    el.innerHTML = `<span class="ix">${i + 1}</span><span class="ch">+</span>`;
    items.push(el);
    if (i >= state.blocks.length) break; // one "add" slot after the last chord, the rest stay quiet
  }
  // keep the grid two full rows tall even with few chords
  while (items.length < 6) { const el = document.createElement('div'); el.className = 'block empty'; el.setAttribute('aria-hidden', 'true'); el.style.visibility = 'hidden'; items.push(el); }
  gridEl.replaceChildren(...items);
  if (!reduced) for (const el of gridEl.querySelectorAll('.block[data-id]')) {
    const r0 = before.get(el.dataset.id); if (!r0) continue;
    const r1 = el.getBoundingClientRect();
    const dx = r0.left - r1.left, dy = r0.top - r1.top;
    if (dx || dy) { el.style.transition = 'none'; el.style.transform = `translate(${dx}px,${dy}px)`; requestAnimationFrame(() => { el.style.transition = ''; el.style.transform = ''; }); }
  }
  gridEl.classList.toggle('moving', moveMode);
}

function moveBlock(from, to) {
  if (from === to || from < 0 || to < 0 || from >= state.blocks.length || to >= state.blocks.length) return false;
  commit(() => {
    const [b] = state.blocks.splice(from, 1);
    state.blocks.splice(to, 0, b);
    state.sel = to;
  }, `آکورد از خانهٔ ${fa(from + 1)} به خانهٔ ${fa(to + 1)} رفت.`);
  return true;
}

function select(i, audition = true) {
  state.sel = i;
  renderGrid(); renderEditor();
  const b = state.blocks[i];
  if (b) hint('grid-hint', `خانهٔ ${fa(i + 1)} انتخاب شد: ${b.chord}`);
  if (audition && b && !playing) auditionChord(b.chord);
  save();
}

function tapBlock(i) {
  if (moveMode) {
    const from = state.sel;
    moveMode = false;
    $('move').setAttribute('aria-pressed', 'false');
    if (!moveBlock(from, i)) { renderGrid(); hint('grid-hint', 'جابه‌جایی لغو شد.'); }
    return;
  }
  select(i);
}

// drag the whole block (no handle); a short touch without movement is a tap
let drag = null;
gridEl.addEventListener('pointerdown', e => {
  const el = e.target.closest('.block[data-id]');
  if (!el || e.button > 0) return;
  const i = Number(el.dataset.i);
  const r = el.getBoundingClientRect();
  drag = { i, el, id: e.pointerId, x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, on: false, target: i,
    // layout boxes, not mid-animation transforms
    rects: [...gridEl.querySelectorAll('.block[data-id]')].map(b => { const g = gridEl.getBoundingClientRect(); return new DOMRect(g.left + b.offsetLeft, g.top + b.offsetTop, b.offsetWidth, b.offsetHeight); }) };
  el.setPointerCapture(e.pointerId);
});
gridEl.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on && Math.hypot(dx, dy) < 8) return;
  if (!drag.on) {
    drag.on = true;
    const c = drag.el.cloneNode(true);
    const r = drag.rects[drag.i];
    c.classList.add('drag'); c.classList.remove('playing');
    Object.assign(c.style, { width: r.width + 'px', height: r.height + 'px', left: '0', top: '0' });
    document.body.append(c);
    drag.clone = c;
    drag.el.classList.add('ghost');
    hint('grid-hint', 'رها کن تا در این خانه قرار بگیرد.');
  }
  drag.clone.style.transform = `translate(${e.clientX - drag.ox}px,${e.clientY - drag.oy}px) scale(1.06)`;
  let best = drag.i, bd = Infinity;
  drag.rects.forEach((r, k) => { const d = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); if (d < bd) { bd = d; best = k; } });
  if (best !== drag.target) {
    gridEl.querySelectorAll('.block.target').forEach(b => b.classList.remove('target'));
    drag.target = best;
    if (best !== drag.i) gridEl.querySelector(`.block[data-i="${best}"]`)?.classList.add('target');
  }
});
function endDrag(e, cancelled) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  d.clone?.remove();
  d.el.classList.remove('ghost');
  gridEl.querySelectorAll('.block.target').forEach(b => b.classList.remove('target'));
  if (cancelled) return;
  if (!d.on) { tapBlock(d.i); return; }
  if (moveMode) { moveMode = false; $('move').setAttribute('aria-pressed', 'false'); }
  if (!moveBlock(d.i, d.target)) { renderGrid(); hint('grid-hint', 'سر جای خودش ماند.'); }
}
gridEl.addEventListener('pointerup', e => endDrag(e, false));
gridEl.addEventListener('pointercancel', e => endDrag(e, true));
gridEl.addEventListener('click', e => {
  const empty = e.target.closest('.block.empty[data-empty]');
  if (empty) addBlock();
});
gridEl.addEventListener('keydown', e => {
  const el = e.target.closest('.block[data-id]');
  if (!el) return;
  const i = Number(el.dataset.i);
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapBlock(i); }
  else if ((e.altKey || e.ctrlKey) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
    const to = i + (e.key === 'ArrowRight' ? 1 : -1);
    if (moveBlock(i, to)) gridEl.querySelector(`.block[data-i="${to}"]`)?.focus();
  } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); state.sel = i; deleteBlock(); }
});

// editor
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const QNAME = q => q === '' ? 'ماژور' : q === 'm' ? 'm مینور' : q.replace('b5', '♭5');
let draft = { root: 'A', quality: 'm', bars: 1 };
function current() {
  const b = state.blocks[state.sel];
  if (!b) return draft;
  const c = parseChord(b.chord);
  return { root: c.rootName, quality: c.quality, bars: b.bars };
}
$('roots').replaceChildren(...ROOTS.map(r => { const b = document.createElement('button'); b.type = 'button'; b.textContent = r.replace('b', '♭').replace('#', '♯'); b.dataset.v = r; return b; }));
$('quals').replaceChildren(...QUALITY_MENU.map(q => { const b = document.createElement('button'); b.type = 'button'; b.textContent = QNAME(q); b.dataset.v = q; return b; }));
function renderEditor() {
  const c = current();
  for (const b of $('roots').children) b.setAttribute('aria-pressed', String(b.dataset.v === c.root || enharm(b.dataset.v) === enharm(c.root)));
  for (const b of $('quals').children) b.setAttribute('aria-pressed', String(b.dataset.v === c.quality));
  $('bars-out').textContent = fa(c.bars) + ' میزان';
  const has = !!state.blocks[state.sel];
  $('del').disabled = !has; $('move').disabled = state.blocks.length < 2 || !has;
  $('add').disabled = state.blocks.length >= 16;
  $('quick').replaceChildren(...diatonic(state.tonic, state.mode).map(ch => { const b = document.createElement('button'); b.type = 'button'; b.textContent = ch; b.dataset.v = ch; return b; }));
}
const enharm = r => ({ 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb' }[r] || r);
function editSelected(patch, label) {
  const b = state.blocks[state.sel];
  const c = { ...current(), ...patch };
  draft = c;
  if (!b) { renderEditor(); return; }
  const chord = c.root + c.quality;
  if (chord === b.chord && c.bars === b.bars) return;
  commit(() => { b.chord = chord; b.bars = c.bars; }, label || `خانهٔ ${fa(state.sel + 1)}: ${chord}، ${fa(c.bars)} میزان`);
  if (!playing) auditionChord(chord);
}
$('roots').addEventListener('click', e => { const b = e.target.closest('button'); if (b) editSelected({ root: b.dataset.v }); });
$('quals').addEventListener('click', e => { const b = e.target.closest('button'); if (b) editSelected({ quality: b.dataset.v }); });
$('bars-minus').addEventListener('click', () => editSelected({ bars: Math.max(1, current().bars - 1) }));
$('bars-plus').addEventListener('click', () => editSelected({ bars: Math.min(8, current().bars + 1) }));
function addBlock(chord) {
  if (state.blocks.length >= 16) { hint('grid-hint', 'حداکثر ۱۶ آکورد.'); return; }
  const c = current();
  const nb = { id: bid(), chord: chord || c.root + c.quality, bars: chord ? 1 : c.bars };
  const at = state.blocks.length ? state.sel + 1 : 0;
  commit(() => { state.blocks.splice(at, 0, nb); state.sel = at; }, `افزوده شد در خانهٔ ${fa(at + 1)}: ${nb.chord}. نت یا نوع را عوض کن یا دوباره «افزودن» را بزن.`);
  if (!playing) auditionChord(nb.chord);
}
$('add').addEventListener('click', () => addBlock());
$('quick').addEventListener('click', e => { const b = e.target.closest('button'); if (b) addBlock(b.dataset.v); });
function deleteBlock() {
  const i = state.sel;
  if (!state.blocks[i]) return;
  const name = state.blocks[i].chord;
  commit(() => { state.blocks.splice(i, 1); state.sel = Math.max(0, i - 1); }, `«${name}» حذف شد. با «برگردان» بازمی‌گردد.`);
}
$('del').addEventListener('click', deleteBlock);
$('move').addEventListener('click', () => {
  if (!state.blocks[state.sel]) return;
  moveMode = !moveMode;
  $('move').setAttribute('aria-pressed', String(moveMode));
  renderGrid();
  hint('grid-hint', moveMode ? `خانهٔ مقصد را لمس کن تا «${state.blocks[state.sel].chord}» به آنجا برود.` : 'جابه‌جایی لغو شد.');
});

// key-based progression and text entry
$('tonic').replaceChildren(...['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map(t => new Option(t, t)));
function fillProg() { $('prog').replaceChildren(...KEY_PROGRESSIONS[$('mode').value].map(p => new Option(p.label, p.id))); }
$('tonic').value = state.tonic; $('mode').value = state.mode; fillProg(); $('prog').value = state.prog;
$('mode').addEventListener('change', () => { fillProg(); state.mode = $('mode').value; renderEditor(); save(); });
$('tonic').addEventListener('change', () => { state.tonic = $('tonic').value; renderEditor(); save(); });
$('prog').addEventListener('change', () => { state.prog = $('prog').value; save(); });
$('apply-key').addEventListener('click', () => {
  state.tonic = $('tonic').value; state.mode = $('mode').value; state.prog = $('prog').value;
  const list = keyProgression(state.tonic, state.mode, state.prog);
  commit(() => { state.blocks = list.map(b => ({ id: bid(), ...b })); state.sel = 0; }, 'توالی از روی گام چیده شد.');
});
$('apply-text').addEventListener('click', () => {
  try {
    const list = parseProgression($('chord-text').value);
    if (!list.length || list.length > 16) throw new Error('بین ۱ تا ۱۶ آکورد بنویس.');
    commit(() => { state.blocks = list.map(b => ({ id: bid(), ...b })); state.sel = 0; }, 'آکوردها از متن چیده شدند.');
    $('text-err').textContent = '';
  } catch (e) { $('text-err').textContent = e.message; }
});
document.querySelector('#p-chords details').addEventListener('toggle', e => { if (e.target.open) $('chord-text').value = formatProgression(state.blocks); });

// short, soft preview when a chord is chosen
function auditionChord(label) {
  if (!loaded || !ctx) return;
  unlock();
  const c = parseChord(label); if (!c) return;
  const t = ctx.currentTime + 0.03;
  const notes = [{ midi: bassNote(c), vel: 34 }, ...voice(c, null).map((m, j) => ({ midi: m, vel: 36 + j }))];
  piano.prepare(notes).then(() => { for (const n of notes) piano.noteOn(n.midi, n.vel, t + (n.midi < 48 ? 0 : 0.012), 0.9); }).catch(() => {});
}
function auditionNote(midi) {
  if (!loaded || !ctx || midi == null || playing) return;
  unlock();
  piano.prepare([{ midi, vel: 56 }]).then(() => piano.noteOn(midi, 56, ctx.currentTime + 0.02, 0.5)).catch(() => {});
}

// ------------------------------------------------------------------ staff
const staff = $('staff'), staffWrap = $('staff-wrap');
const TOP = 46, GAP = 12, HALF = GAP / 2;
const yOf = step => TOP + (S.TOP_LINE_STEP - step) * HALF;
const stepOf = y => S.clampStep(S.TOP_LINE_STEP - (y - TOP) / HALF);
const scoreUndo = [];
let noteSel = -1, ghost = null, staffX = [];
const DUR_LABEL = { w: '𝅝', h: '𝅗𝅥', q: '♩', e: '♪', s: '𝅘𝅥𝅯' };
const DUR_NAME = { w: 'گرد', h: 'سفید', q: 'سیاه', e: 'چنگ', s: 'دولاچنگ' };
$('durs').replaceChildren(...S.DURATION_ORDER.map(d => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = d; b.textContent = DUR_LABEL[d]; b.setAttribute('aria-label', DUR_NAME[d]); return b; }));
$('accs').replaceChildren(...[[0, '♮', 'بکار'], [1, '♯', 'دیز'], [-1, '♭', 'بمل']].map(([v, t, n]) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = v; b.textContent = t; b.setAttribute('aria-label', n); return b; }));

function scoreCommit(next, msg, keepSel) {
  scoreUndo.push(JSON.stringify(state.score));
  if (scoreUndo.length > 80) scoreUndo.shift();
  state.score = next;
  if (keepSel !== undefined) noteSel = keepSel;
  noteSel = Math.min(noteSel, state.score.notes.length - 1);
  $('n-undo').disabled = false;
  if (msg) hint('score-hint', msg);
  renderStaff(); renderNoteTools();
  if (player && (playing || starting)) player.replan();
  save();
}
$('n-undo').addEventListener('click', () => {
  const s = scoreUndo.pop(); if (!s) return;
  state.score = JSON.parse(s);
  noteSel = Math.min(noteSel, state.score.notes.length - 1);
  $('n-undo').disabled = !scoreUndo.length;
  hint('score-hint', 'آخرین تغییر نت برگشت.');
  renderStaff(); renderNoteTools(); save();
});

function renderNoteTools() {
  const n = state.score.notes[noteSel];
  const dur = n ? n.dur : state.dur, dot = n ? !!n.dot : state.dot, acc = n ? (n.acc || 0) : state.acc;
  for (const b of $('durs').children) b.setAttribute('aria-checked', String(b.dataset.v === dur));
  for (const b of $('accs').children) b.setAttribute('aria-checked', String(Number(b.dataset.v) === acc));
  $('dot').setAttribute('aria-pressed', String(dot));
  for (const id of ['n-del', 'n-up', 'n-down']) $(id).disabled = !n;
  $('rest').textContent = n?.rest ? 'نت' : 'سکوت';
  for (const b of $('source').children) b.setAttribute('aria-checked', String(b.dataset.v === state.source));
}
$('durs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.dur = b.dataset.v;
  if (state.score.notes[noteSel]) scoreCommit(S.replaceAt(state.score, noteSel, { dur: b.dataset.v }), `کشش: ${DUR_NAME[b.dataset.v]}`);
  else renderNoteTools();
  save();
});
$('dot').addEventListener('click', () => {
  const n = state.score.notes[noteSel];
  state.dot = n ? !n.dot : !state.dot;
  if (n) scoreCommit(S.replaceAt(state.score, noteSel, { dot: !n.dot }), n.dot ? 'نقطه برداشته شد' : 'نقطه‌دار شد');
  else renderNoteTools();
});
$('accs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const v = Number(b.dataset.v);
  state.acc = v;
  const n = state.score.notes[noteSel];
  if (n && !n.rest) { scoreCommit(S.replaceAt(state.score, noteSel, { acc: v }), S.labelOf({ ...n, acc: v })); auditionNote(S.midiOf({ ...n, acc: v })); }
  else renderNoteTools();
});
$('rest').addEventListener('click', () => {
  const n = state.score.notes[noteSel];
  if (n) {
    if (n.rest) scoreCommit(S.replaceAt(state.score, noteSel, { rest: false, step: 35, acc: 0 }), 'سکوت به نت تبدیل شد');
    else scoreCommit(S.replaceAt(state.score, noteSel, { rest: true }), 'نت به سکوت تبدیل شد');
  } else {
    scoreCommit(S.insertAt(state.score, state.score.notes.length, { rest: true, dur: state.dur, dot: state.dot }), 'سکوت اضافه شد', state.score.notes.length);
  }
});
function nudge(d) {
  const n = state.score.notes[noteSel]; if (!n || n.rest) return;
  const step = S.clampStep(n.step + d);
  scoreCommit(S.replaceAt(state.score, noteSel, { step }), S.labelOf({ ...n, step }));
  auditionNote(S.midiOf({ ...n, step }));
}
$('n-up').addEventListener('click', () => nudge(1));
$('n-down').addEventListener('click', () => nudge(-1));
$('n-del').addEventListener('click', () => {
  if (!state.score.notes[noteSel]) return;
  const label = S.labelOf(state.score.notes[noteSel]);
  scoreCommit(S.removeAt(state.score, noteSel), `«${label}» حذف شد`, noteSel - 1);
});
$('source').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state.source = b.dataset.v;
  renderNoteTools(); save();
  if (playing) { stop(); togglePlay(); }
});
$('score-apply').addEventListener('click', () => {
  try { scoreCommit(S.fromText($('score-text').value), 'نت‌ها از متن خوانده شدند', -1); $('score-err').textContent = ''; }
  catch (e) { $('score-err').textContent = e.message; }
});
$('score-copy').addEventListener('click', () => { $('score-text').value = S.toText(state.score); });

const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.append(e); return e; }
const durWidth = ticks => 30 + 13 * Math.log2(ticks / 120);
function renderStaff(scrollToSel) {
  const lay = S.layout(state.score, state.meter);
  const meter = METERS[state.meter];
  staff.replaceChildren();
  const g = el('g', {}, staff);
  let x = 96;
  staffX = [];
  let lastBar = 0;
  const barXs = [];
  lay.forEach(it => {
    if (it.bar !== lastBar) { barXs.push(x - 10); x += 8; lastBar = it.bar; }
    staffX.push(x + (it.note.acc && !it.note.rest ? 8 : 0));
    x += durWidth(it.ticks) + (it.note.acc || it.showNatural ? 12 : 0);
  });
  const width = Math.max(staffWrap.clientWidth || 320, x + 140);
  staff.setAttribute('width', width); staff.setAttribute('viewBox', `0 0 ${width} 178`);
  el('rect', { x: 0, y: 0, width, height: 178, fill: 'transparent' }, g);
  for (let i = 0; i < 5; i++) el('line', { x1: 8, x2: width - 8, y1: TOP + i * GAP, y2: TOP + i * GAP, stroke: '#3b2f25', 'stroke-width': 1 }, g);
  el('path', { d: 'M33 136 C25 137 22 128 28 125 C33 122 38 128 34 132 M34 132 L40 36 C41 24 52 26 49 40 C46 54 24 62 22 82 C20 100 34 108 45 103 C55 98 54 82 43 80 C32 78 28 92 37 96', fill: 'none', stroke: '#1e1611', 'stroke-width': 3.2, 'stroke-linecap': 'round' }, g);
  const [num, den] = state.meter.split('/');
  for (const [txt, y] of [[num, TOP + 21], [den, TOP + 45]]) el('text', { x: 72, y, 'font-size': 23, 'font-weight': 700, 'font-family': 'Georgia,serif', 'text-anchor': 'middle', fill: '#1e1611' }, g).textContent = txt;
  for (const bx of barXs) el('line', { x1: bx, x2: bx, y1: TOP, y2: TOP + 4 * GAP, stroke: '#3b2f25', 'stroke-width': 1.3 }, g);
  barXs.forEach((bx, i) => { el('text', { x: bx + 3, y: TOP - 14, 'font-size': 10, fill: '#7a6450', 'font-family': 'system-ui' }, g).textContent = String(i + 2); });
  // end area for appending
  const endX = x;
  el('rect', { x: endX - 6, y: TOP - 30, width: 120, height: 4 * GAP + 60, fill: '#d8ad62', opacity: .12, rx: 8 }, g);
  el('text', { x: endX + 54, y: TOP + 4 * GAP + 26, 'font-size': 11, fill: '#7a6450', 'text-anchor': 'middle', 'font-family': 'Vazirmatn,sans-serif', direction: 'rtl' }, g).textContent = 'برای نت بعدی اینجا بزن';
  lay.forEach((it, k) => drawNote(g, it, staffX[k], k));
  if (ghost) {
    const gy = yOf(ghost.step);
    el('ellipse', { cx: ghost.x, cy: gy, rx: 6.8, ry: 4.8, transform: `rotate(-20 ${ghost.x} ${gy})`, fill: '#a5561f', opacity: .55 }, g);
    ledgers(g, ghost.x, ghost.step, '#a5561f');
    const lab = el('text', { x: ghost.x, y: Math.max(14, gy - 16), 'font-size': 13, 'font-weight': 700, fill: '#a5561f', 'text-anchor': 'middle', 'font-family': 'system-ui' }, g);
    lab.textContent = S.labelOf({ step: ghost.step, acc: state.acc });
  }
  if (scrollToSel && noteSel >= 0) staffWrap.scrollLeft = Math.max(0, staffX[noteSel] - staffWrap.clientWidth / 2);
}
function ledgers(g, x, step, color = '#3b2f25') {
  for (let s = S.BOTTOM_LINE_STEP - 2; s >= step; s -= 2) el('line', { x1: x - 11, x2: x + 11, y1: yOf(s), y2: yOf(s), stroke: color, 'stroke-width': 1.2 }, g);
  for (let s = S.TOP_LINE_STEP + 2; s <= step; s += 2) el('line', { x1: x - 11, x2: x + 11, y1: yOf(s), y2: yOf(s), stroke: color, 'stroke-width': 1.2 }, g);
}
function drawNote(g, it, x, k) {
  const n = it.note;
  const cls = k === noteSel ? 'sel' : it.overflow ? 'over' : '';
  const grp = el('g', { 'data-k': k, class: cls }, g);
  const ink = '#1e1611';
  const fillC = cls ? null : ink;
  const att = o => (fillC ? { ...o } : o);
  if (n.rest) {
    const y = TOP;
    if (n.dur === 'w') el('rect', att({ x: x - 7, y: y + GAP, width: 14, height: 6, fill: fillC || 'currentColor' }), grp);
    else if (n.dur === 'h') el('rect', att({ x: x - 7, y: y + 2 * GAP - 6, width: 14, height: 6, fill: fillC || 'currentColor' }), grp);
    else if (n.dur === 'q') el('path', { d: `M${x - 3} ${y + 6} l7 9 -6 7 7 9 c-6 -3 -10 0 -6 6 c-7 -4 -6 -11 2 -10 l-6 -8 5 -6z`, fill: fillC || 'currentColor', stroke: 'none' }, grp);
    else {
      el('circle', { cx: x - 3, cy: y + 16, r: 3, fill: fillC || 'currentColor' }, grp);
      el('path', { d: `M${x - 3} ${y + 18} q6 2 9 -4 l-7 22`, fill: 'none', stroke: fillC || 'currentColor', 'stroke-width': 1.6 }, grp);
      if (n.dur === 's') { el('circle', { cx: x - 6, cy: y + 27, r: 3, fill: fillC || 'currentColor' }, grp); el('path', { d: `M${x - 6} ${y + 29} q6 2 9 -4`, fill: 'none', stroke: fillC || 'currentColor', 'stroke-width': 1.6 }, grp); }
    }
    if (n.dot) el('circle', { cx: x + 10, cy: TOP + 15, r: 2, fill: fillC || 'currentColor' }, grp);
  } else {
    const y = yOf(n.step);
    ledgers(grp, x, n.step);
    const hollow = n.dur === 'w' || n.dur === 'h';
    el('ellipse', { cx: x, cy: y, rx: 6.8, ry: 4.8, transform: `rotate(-20 ${x} ${y})`, fill: hollow ? 'none' : (fillC || 'currentColor'), stroke: fillC || 'currentColor', 'stroke-width': hollow ? 2 : 1 }, grp);
    if (n.dur !== 'w') {
      const up = n.step < 34;
      const sx = up ? x + 6 : x - 6, sy2 = up ? y - 34 : y + 34;
      el('line', { x1: sx, x2: sx, y1: y, y2: sy2, stroke: fillC || 'currentColor', 'stroke-width': 1.4 }, grp);
      const flags = n.dur === 'e' ? 1 : n.dur === 's' ? 2 : 0;
      for (let f = 0; f < flags; f++) {
        const fy = sy2 + (up ? f * 8 : -f * 8);
        el('path', { d: up ? `M${sx} ${fy} c2 8 10 10 8 20 c0 -6 -4 -10 -8 -12` : `M${sx} ${fy} c2 -8 10 -10 8 -20 c0 6 -4 10 -8 12`, fill: fillC || 'currentColor', stroke: 'none' }, grp);
      }
    }
    if (n.dot) el('circle', { cx: x + 11, cy: n.step % 2 === S.TOP_LINE_STEP % 2 ? y - 3 : y, r: 2, fill: fillC || 'currentColor' }, grp);
    const accTxt = n.acc === 1 ? '♯' : n.acc === -1 ? '♭' : it.showNatural ? '♮' : '';
    if (accTxt) el('text', { x: x - 16, y: y + 5, 'font-size': 17, 'text-anchor': 'middle', fill: fillC || 'currentColor', 'font-family': '"Apple Symbols","Segoe UI Symbol","Noto Sans Symbols 2",serif' }, grp).textContent = accTxt;
  }
  // generous invisible hit area
  el('rect', { x: x - 13, y: 6, width: 26, height: 166, fill: 'transparent' }, grp);
}
let staffPlaying = -1;
function setStaffPlay(i) {
  if (i === staffPlaying) return;
  staff.querySelector('g[data-k].play')?.classList.remove('play');
  staffPlaying = i;
  if (i < 0) return;
  const g = staff.querySelector(`g[data-k="${i}"]`);
  if (g) {
    g.classList.add('play');
    if (!$('p-score').hidden) {
      const x = staffX[i];
      if (x < staffWrap.scrollLeft + 60 || x > staffWrap.scrollLeft + staffWrap.clientWidth - 60) staffWrap.scrollTo({ left: Math.max(0, x - 80), behavior: reduced ? 'auto' : 'smooth' });
    }
  }
}
function svgPoint(e) {
  const r = staff.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
let staffPress = null;
staff.addEventListener('pointerdown', e => {
  const p = svgPoint(e);
  const k = staffX.findIndex(x => Math.abs(x - p.x) < 14);
  staffPress = { x0: e.clientX, y0: e.clientY, k, p, id: e.pointerId, moved: false };
  staff.setPointerCapture(e.pointerId);
  ghost = { x: k >= 0 ? staffX[k] : p.x, step: stepOf(p.y) };
  renderStaff();
});
staff.addEventListener('pointermove', e => {
  if (!staffPress || e.pointerId !== staffPress.id) return;
  const p = svgPoint(e);
  if (Math.abs(e.clientX - staffPress.x0) > 24 && !staffPress.moved) {
    // horizontal swipe: scroll the staff instead of entering a note
    staffPress.scroll = true; ghost = null;
  }
  if (staffPress.scroll) { staffWrap.scrollLeft -= e.movementX || 0; renderStaff(); return; }
  if (Math.abs(e.clientY - staffPress.y0) > 4) staffPress.moved = true;
  ghost = { x: ghost?.x ?? p.x, step: stepOf(p.y) };
  renderStaff();
});
staff.addEventListener('pointerup', e => {
  if (!staffPress || e.pointerId !== staffPress.id) return;
  const press = staffPress; staffPress = null;
  const step = ghost?.step;
  ghost = null;
  if (press.scroll || step == null) { renderStaff(); return; }
  const k = press.k;
  if (k >= 0) {
    const n = state.score.notes[k];
    if (k === noteSel && !n.rest && step !== n.step) {
      scoreCommit(S.replaceAt(state.score, k, { step }), S.labelOf({ ...n, step }));
      auditionNote(S.midiOf({ ...n, step }));
    } else if (k === noteSel && n.rest) {
      scoreCommit(S.replaceAt(state.score, k, { rest: false, step, acc: state.acc }), 'سکوت به نت تبدیل شد');
    } else {
      noteSel = k; renderStaff(); renderNoteTools();
      hint('score-hint', `انتخاب شد: ${S.labelOf(n)}. برای تغییر ارتفاع دوباره روی حامل بزن.`);
      if (!n.rest) auditionNote(S.midiOf(n));
    }
    return;
  }
  // insert where tapped (between notes, or at the end)
  const at = staffX.filter(x => x < press.p.x).length;
  const note = { step, acc: state.acc, dur: state.dur, dot: state.dot };
  scoreCommit(S.insertAt(state.score, at, note), `افزوده شد: ${S.labelOf(note)} (${DUR_NAME[state.dur]})`, at);
  auditionNote(S.midiOf(note));
  const x = staffX[at];
  if (x > staffWrap.scrollLeft + staffWrap.clientWidth - 140) staffWrap.scrollLeft = x - staffWrap.clientWidth + 160;
});
staff.addEventListener('pointercancel', () => { staffPress = null; ghost = null; renderStaff(); });
staff.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { noteSel = Math.max(-1, Math.min(state.score.notes.length - 1, noteSel + (e.key === 'ArrowRight' ? 1 : -1))); renderStaff(true); renderNoteTools(); }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(e.key === 'ArrowUp' ? 1 : -1); }
  else if (e.key === 'Delete' || e.key === 'Backspace') $('n-del').click();
});
staff.tabIndex = 0;

// ------------------------------------------------------------------ style & sound
$('patterns').replaceChildren(...Object.entries(PATTERNS).map(([id, p]) => {
  const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = id;
  b.innerHTML = '<b></b><span></span><small dir="ltr"></small>';
  b.querySelector('b').textContent = p.label; b.querySelector('span').textContent = p.about;
  b.querySelector('small').textContent = `${p.meter} · ${p.bpm} BPM`;
  return b;
}));
function renderStyle() {
  for (const b of $('patterns').children) b.setAttribute('aria-checked', String(b.dataset.v === state.pattern));
  for (const [id, key] of [['sub', 'sub'], ['dyn', 'dynamics'], ['room', 'room']]) for (const b of $(id).children) b.setAttribute('aria-checked', String(b.dataset.v === state[key]));
  $('volume').value = state.volume; $('loop').checked = state.loop; $('click').checked = state.click; $('pnoise').checked = state.pnoise;
}
function renderDock() {
  $('bpm').value = state.bpm;
  $('meter').value = state.meter;
  const p = $('pedal');
  p.dataset.v = state.pedal;
  $('pedal-label').textContent = { on: 'پدال کامل', half: 'نیم‌پدال', off: 'بدون پدال' }[state.pedal];
  $('pedal-short').textContent = { on: 'کامل', half: 'نیم', off: 'خاموش' }[state.pedal];
  p.setAttribute('aria-label', 'پدال ساستین: ' + $('pedal-label').textContent);
  drawBeats(state.meter, -1);
}
$('patterns').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const p = PATTERNS[b.dataset.v];
  state.pattern = b.dataset.v;
  // A style brings its suggested settings; each stays editable on its own afterwards.
  state.meter = p.meter; state.bpm = p.bpm; state.sub = 'auto'; state.pedal = p.pedal;
  renderStyle(); renderDock(); renderStaff(); save();
  if (player && playing) player.replan();
});
for (const [id, key] of [['sub', 'sub'], ['dyn', 'dynamics'], ['room', 'room']]) $(id).addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  state[key] = b.dataset.v; renderStyle(); applyVolume(); save();
});
$('volume').addEventListener('input', () => { state.volume = Number($('volume').value); applyVolume(); save(); });
$('loop').addEventListener('change', () => { state.loop = $('loop').checked; save(); });
$('click').addEventListener('change', () => { state.click = $('click').checked; save(); });
$('pnoise').addEventListener('change', () => { state.pnoise = $('pnoise').checked; if (piano) piano.pedalNoise = state.pnoise ? 1 : 0; save(); });

// dock controls
function setBpm(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) { $('bpm').value = state.bpm; return; }
  state.bpm = Math.max(40, Math.min(200, n)); $('bpm').value = state.bpm; save();
}
$('bpm').addEventListener('change', () => setBpm($('bpm').value));
$('bpm').addEventListener('keydown', e => { if (e.key === 'Enter') { setBpm($('bpm').value); e.target.blur(); } });
for (const [id, d] of [['bpm-minus', -1], ['bpm-plus', 1]]) {
  const b = $(id); let timer, rep;
  const step = () => setBpm(state.bpm + d);
  b.addEventListener('pointerdown', () => { step(); timer = setTimeout(() => { rep = setInterval(step, 70); }, 380); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { clearTimeout(timer); clearInterval(rep); });
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); step(); } });
}
$('meter').addEventListener('change', () => { state.meter = $('meter').value; renderDock(); renderStaff(); save(); });
$('pedal').addEventListener('click', () => {
  state.pedal = { on: 'half', half: 'off', off: 'on' }[state.pedal];
  renderDock(); save();
});

// ------------------------------------------------------------------ MIDI export
$('midi').addEventListener('click', async () => {
  const bytes = buildMidi({ ...playState(), passes: 2 });
  const msg = $('midi-msg');
  try {
    if (window.claude?.use) {
      // Preview host: .mid is not on its download list, so the file travels inside a zip.
      const dl = await window.claude.use('downloads');
      if (!dl) throw new Error('unavailable');
      await dl.save({ filename: 'hamnavaz-midi.zip', data: zipStore([{ name: 'hamnavaz.mid', data: bytes }]) });
      msg.textContent = 'فایل zip حاوی hamnavaz.mid ذخیره شد.';
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }));
      a.download = 'hamnavaz.mid'; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      msg.textContent = 'hamnavaz.mid ذخیره شد: تمپو، میزان، طول نت‌ها و پدال در فایل هست.';
    }
  } catch (e) { msg.textContent = e?.code === 'declined' ? 'ذخیره لغو شد.' : 'ذخیرهٔ فایل در این نما ممکن نشد.'; }
});

// ------------------------------------------------------------------ A/B sheet
const AB = [
  ['AB-old-then-new', 'A سپس B', 'اول صدای قبلی هم‌نواز، ۱٫۵ ثانیه سکوت، بعد گرند جدید'],
  ['A-old-engine', 'A · صدای قبلی', 'بانک قبلی با تنظیمات پیش‌فرض صفحهٔ قبلی'],
  ['B-new-grand', 'B · گرند جدید', 'Salamander C5، لایه‌های نرم، پدال کامل'],
  ['pedal-off-then-on', 'بدون پدال سپس پدال کامل', 'همان اجرا با دو حالت پدال'],
  ['pedal-off', 'بدون پدال', 'فقط انگشت؛ دمپرها با رهاشدن کلاویه'],
  ['pedal-half', 'نیم‌پدال', 'بم می‌ماند، زیر زودتر خاموش می‌شود'],
  ['pedal-on', 'پدال کامل', 'تعویض پدال دقیقاً روی آکورد جدید'],
  ['style-6-8-pop', 'سبک: شش‌وهشت پاپ', '۱۰۴ BPM، نیم‌پدال'],
  ['style-vocal-response', 'سبک: جواب آواز', 'آکورد نرم، جواب کوتاه در انتهای میزان'],
  ['style-sad-pop', 'سبک: Sad Pop (آرپژ شما)', '۸۰ BPM، پدال کامل؛ میزان دومِ همان آکورد فقط طنین'],
];
$('ab-list').replaceChildren(...AB.map(([f, t, d]) => {
  const div = document.createElement('div'); div.className = 'ab-item';
  div.innerHTML = '<b></b><span></span><audio controls preload="none"></audio>';
  div.querySelector('b').textContent = t; div.querySelector('span').textContent = d;
  div.querySelector('audio').src = './ab/' + f + '.mp3';
  return div;
}));
$('ab-list').addEventListener('play', e => { if (playing) stop(); for (const a of $('ab-list').querySelectorAll('audio')) if (a !== e.target) a.pause(); }, true);
if (window.HamnavazAssets) { $('ab-open').hidden = true; $('back-portal').hidden = false; }
$('ab-open').addEventListener('click', () => { $('ab').hidden = false; $('ab-close').focus(); });
const closeAB = () => { $('ab').hidden = true; for (const a of $('ab-list').querySelectorAll('audio')) a.pause(); $('ab-open').focus(); };
$('ab-close').addEventListener('click', closeAB);
$('ab').addEventListener('click', e => { if (e.target.id === 'ab') closeAB(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('ab').hidden) closeAB(); });

// ------------------------------------------------------------------ boot
renderGrid(); renderEditor(); renderStyle(); renderDock(); renderNoteTools(); showIdleMonitor();
openTab(tabs.includes(state.tab) ? state.tab : 'chords');
$('undo').disabled = true;
let resizeT;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (!$('p-score').hidden) renderStaff(); }, 120); });

// test hook (read-only view of state plus the player)
window.__hz = { state, get playing() { return playing; }, get ramp() { return { ...ramp }; }, get loaded() { return loaded; }, get ctx() { return ctx; }, get piano() { return piano; }, planBars: () => planBars(state.blocks), moveBlock, selectNote: i => { noteSel = i; renderStaff(); renderNoteTools(); }, get noteSel() { return noteSel; } };

// ------------------------------------------------------------------ sing, I'll accompany
// The microphone is read only while recording, analysed on this device and never stored or sent.
const sing = { stream: null, node: null, src: null, sink: null, chunks: [], len: 0, sr: 48000, t0: 0, timer: 0, result: null, variant: 'pop' };
const SING_MAX = 20;
const NOTE_FA = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
function singMsg(text) { $('sing-msg').textContent = text; }
function openSing() {
  if (playing || starting) stop();
  $('sing').hidden = false; $('sing-rec').focus();
}
function closeSing() {
  singStop(false);
  $('sing').hidden = true; $('sing-open').focus();
}
async function singStart() {
  if (!navigator.mediaDevices?.getUserMedia) { singMsg('این مرورگر اجازهٔ دسترسی به میکروفون نمی‌دهد. در سافاری یا کروم تازه امتحان کن.'); return; }
  if (playing || starting) stop();
  initAudio();
  $('sing-rec').disabled = true; singMsg('اجازهٔ میکروفون…');
  try {
    sing.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
  } catch (e) {
    $('sing-rec').disabled = false;
    const framed = (() => { try { return window.top !== window; } catch { return true; } })();
    singMsg(framed ? 'این صفحه داخل یک قاب (پیش‌نمایش) باز است و میزبانش اجازهٔ میکروفون نمی‌دهد. صدایت را با Voice Memos ضبط کن و «فایل صدا» را بزن، یا روی سایت امتحان کن.'
      : e?.name === 'NotAllowedError' ? 'اجازهٔ میکروفون داده نشد. از تنظیمات مرورگر برای این سایت میکروفون را مجاز کن و دوباره بزن؛ یا صدایت را ضبط کن و «فایل صدا» را بزن.'
      : 'میکروفون پیدا نشد یا در دسترس نیست. می‌توانی یک فایل صدا انتخاب کنی.');
    return;
  }
  if (ctx.state !== 'running') await ctx.resume();
  sing.sr = ctx.sampleRate; sing.chunks = []; sing.len = 0; sing.result = null;
  sing.src = ctx.createMediaStreamSource(sing.stream);
  sing.node = ctx.createScriptProcessor(2048, 1, 1);
  sing.sink = ctx.createGain(); sing.sink.gain.value = 0;
  sing.node.onaudioprocess = e => {
    const x = new Float32Array(e.inputBuffer.getChannelData(0));
    sing.chunks.push(x); sing.len += x.length;
    singLive(x);
    if (sing.len / sing.sr >= SING_MAX) singStop(true);
  };
  sing.src.connect(sing.node); sing.node.connect(sing.sink); sing.sink.connect(ctx.destination);
  sing.t0 = performance.now();
  sing.timer = setInterval(() => { $('sing-time').textContent = clock((performance.now() - sing.t0) / 1000); }, 200);
  $('sing-result').hidden = true;
  $('sing-rec').disabled = false; $('sing-rec').setAttribute('aria-pressed', 'true');
  $('sing-rec-label').textContent = 'تمام شد';
  singMsg('بخوان… وقتی تمام شد دکمه را بزن.');
}
const clock = s => fa(Math.floor(s / 60)) + ':' + fa(Math.floor(s % 60)).padStart(2, '۰');
function singLive(x) {
  let r = 0; for (let i = 0; i < x.length; i++) r += x[i] * x[i];
  r = Math.sqrt(r / x.length);
  $('sing-level').style.width = Math.min(100, Math.round(Math.sqrt(r) * 220)) + '%';
  const half = new Float32Array(x.length >> 1);
  for (let i = 0; i < half.length; i++) half[i] = (x[2 * i] + x[2 * i + 1]) * 0.5;
  const p = Listen.yin(half, sing.sr / 2);
  if (p) { const m = Math.round(Listen.midiOfHz(p.f0)); $('sing-note').textContent = NOTE_FA[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
}
function singStop(analyse) {
  if (!sing.stream) return;
  clearInterval(sing.timer);
  try { sing.src.disconnect(); sing.node.disconnect(); sing.sink.disconnect(); } catch {}
  sing.node.onaudioprocess = null;
  for (const t of sing.stream.getTracks()) t.stop();
  sing.stream = null;
  $('sing-rec').setAttribute('aria-pressed', 'false'); $('sing-rec-label').textContent = 'شروع ضبط';
  $('sing-level').style.width = '0';
  if (!analyse) { singMsg(''); return; }
  const all = new Float32Array(sing.len); let o = 0;
  for (const c of sing.chunks) { all.set(c, o); o += c.length; }
  sing.chunks = [];
  singMsg('در حال شنیدن و پیدا کردن آکوردها…');
  setTimeout(() => singAnalyse(all), 30);
}
function singAnalyse(samples) {
  const meter = ['4/4', '3/4', '2/4'].includes(state.meter) ? state.meter : '4/4';
  const { frames, hop } = Listen.track(samples, sing.sr);
  const r = Listen.analyse(frames, meter, { hop });
  if (r.error === 'silent') { singMsg('صدایی با نت مشخص نشنیدم. نزدیک‌تر به گوشی و کمی بلندتر بخوان.'); return; }
  if (r.error === 'short') { singMsg('خیلی کوتاه بود. دست‌کم چهار نت و دو ثانیه بخوان.'); return; }
  sing.result = { ...r, meter };
  const k = r.key;
  const sure = k.confidence > 0.45 ? '' : ' (حدسی)';
  $('sing-facts').innerHTML = '';
  for (const [label, value] of [['گام', `<bdi dir="ltr">${k.name}</bdi> ${k.mode === 'minor' ? 'مینور' : 'ماژور'}${sure}`], ['سرعت', fa(r.tempo.bpm)], ['میزان', fa(r.harm.bars) + ' × ' + `<bdi dir="ltr">${meter}</bdi>`], ['نت‌ها', fa(r.melody.length)]]) {
    const s = document.createElement('span'); s.innerHTML = `${label}: <b>${value}</b>`; $('sing-facts').append(s);
  }
  if (Math.abs(r.tuning) >= 15) { const s = document.createElement('span'); s.textContent = `کوک صدا: ${fa(Math.abs(r.tuning))} سنت ${r.tuning < 0 ? 'پایین‌تر' : 'بالاتر'} (اصلاح شد)`; $('sing-facts').append(s); }
  singShowVariant();
  $('sing-result').hidden = false;
  singMsg('یکی از سه هارمونی را انتخاب کن و «بچین و پخش کن» را بزن.');
}
function singShowVariant() {
  for (const b of $('sing-vars').children) b.setAttribute('aria-checked', String(b.dataset.v === sing.variant));
  const blocks = sing.result.harm[sing.variant];
  $('sing-chords').textContent = blocks.map(b => Array(b.bars).fill(b.chord).join(' | ')).join(' | ');
}
$('sing-vars').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !sing.result) return;
  sing.variant = b.dataset.v; singShowVariant();
});
$('sing-rec').addEventListener('click', () => { if (sing.stream) singStop(true); else singStart(); });
$('sing-again').addEventListener('click', () => { $('sing-result').hidden = true; singStart(); });
$('sing-apply').addEventListener('click', () => {
  const r = sing.result; if (!r) return;
  const blocks = r.harm[sing.variant];
  commit(() => { state.blocks = blocks.map(b => ({ id: bid(), chord: b.chord, bars: b.bars })); state.sel = 0; },
    `آکوردها از روی آواز تو چیده شد: ${r.key.name} ${r.key.mode === 'minor' ? 'مینور' : 'ماژور'}.`);
  if (state.meter !== r.meter) { state.meter = r.meter; }
  setBpm(r.tempo.bpm);
  renderDock(); renderStaff();
  if ($('sing-melody').checked) {
    const { notes } = Listen.melodyToScore(r.melody, r.key, { barTicks: METERS[r.meter].barTicks });
    scoreCommit({ ...state.score, notes }, 'ملودی تو روی حامل آمد؛ می‌توانی نت‌ها را اصلاح کنی.');
    state.source = 'both'; renderNoteTools(); save();
  } else if (state.source === 'melody') { state.source = 'chords'; renderNoteTools(); save(); }
  $('sing').hidden = true;
  openTab('chords');
  togglePlay();
});
// A recording made elsewhere (Voice Memos, WhatsApp voice, a file): decoded here, first 30 s used.
$('sing-file').addEventListener('change', async e => {
  const f = e.target.files?.[0]; e.target.value = '';
  if (!f) return;
  if (sing.stream) singStop(false);
  if (f.size > 25e6) { singMsg('فایل خیلی بزرگ است؛ یک تکهٔ کوتاه (زیر ۳۰ ثانیه) بفرست.'); return; }
  initAudio();
  $('sing-result').hidden = true;
  singMsg('در حال باز کردن فایل…');
  try {
    const buf = await new Promise((ok, fail) => { f.arrayBuffer().then(b => { const p = ctx.decodeAudioData(b, ok, fail); if (p?.then) p.then(ok, fail); }, fail); });
    const n = Math.min(buf.length, Math.round(30 * buf.sampleRate)), mono = new Float32Array(n);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
    sing.sr = buf.sampleRate;
    singMsg('در حال شنیدن و پیدا کردن آکوردها…');
    setTimeout(() => singAnalyse(mono), 30);
  } catch {
    singMsg('این فایل باز نشد. یک فایل صوتی معمولی (m4a، mp3 یا wav) انتخاب کن.');
  }
});
$('sing-open').addEventListener('click', openSing);
$('sing-close').addEventListener('click', closeSing);
$('sing').addEventListener('click', e => { if (e.target.id === 'sing') closeSing(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sing').hidden) closeSing(); });

// ------------------------------------------------------------------ practice: section loop, speed-up, count-in
function renderPractice() {
  const pr = state.practice, n = state.blocks.length;
  pr.from = Math.max(0, Math.min(pr.from, n - 1)); pr.to = Math.max(0, Math.min(pr.to, n - 1));
  for (const id of ['pr-from', 'pr-to']) {
    const sel = $(id), v = id === 'pr-from' ? pr.from : pr.to;
    sel.replaceChildren(...state.blocks.map((b, i) => { const o = document.createElement('option'); o.value = i; o.textContent = fa(i + 1) + ' · ' + b.chord; return o; }));
    sel.value = String(v); sel.disabled = !pr.range || !n;
  }
  $('pr-range').checked = pr.range; $('pr-ramp').checked = pr.ramp; $('pr-count').checked = pr.countIn;
  $('pr-start').value = String(pr.startPct); $('pr-step').value = String(pr.step); $('pr-every').value = String(pr.every);
  for (const id of ['pr-start', 'pr-step', 'pr-every']) $(id).disabled = !pr.ramp;
  gridEl.querySelectorAll('.block[data-i]').forEach(el => {
    const i = Number(el.dataset.i), a = Math.min(pr.from, pr.to), b = Math.max(pr.from, pr.to);
    el.classList.toggle('in-range', pr.range && i >= a && i <= b);
  });
  $('practice-sum').textContent = [pr.range && 'تکرار بخش', pr.ramp && 'سرعت پله‌ای', pr.countIn && 'شمارش'].filter(Boolean).join(' · ') || 'خاموش';
  renderPracticeStatus();
}
function renderPracticeStatus() {
  const pr = state.practice;
  let t = '';
  if (pr.ramp) {
    const start = Math.max(30, Math.round(state.bpm * pr.startPct / 100));
    t = playing || starting
      ? (ramp.bpm >= state.bpm ? `به سرعت هدف رسیدی: ${fa(state.bpm)} — آفرین!` : `سرعت الان ${fa(ramp.bpm)} از ${fa(state.bpm)} · دور ${fa(ramp.pass + 1)}`)
      : `از ${fa(start)} شروع می‌شود و هر ${fa(pr.every)} دور ${fa(pr.step)} تا بالا می‌رود تا ${fa(state.bpm)} (سرعت پایین صفحه).`;
  }
  if (pr.range && state.blocks.length) {
    const r = practiceBars();
    t = (t ? t + ' ' : '') + `فقط میزان ${fa(r.from + 1)} تا ${fa(r.to + 1)} تکرار می‌شود.`;
  }
  $('practice-status').textContent = t;
}
function practiceChanged() {
  save(); renderPractice();
  if (player && (playing || starting)) { if (!state.practice.ramp) ramp.on = false; player.replan(); }
}
$('pr-range').addEventListener('change', e => {
  const pr = state.practice; pr.range = e.target.checked;
  if (pr.range && pr.from === pr.to && state.blocks.length > 1) { pr.from = state.sel; pr.to = Math.min(state.blocks.length - 1, state.sel + 1); }
  practiceChanged();
});
$('pr-from').addEventListener('change', e => { state.practice.from = Number(e.target.value); practiceChanged(); });
$('pr-to').addEventListener('change', e => { state.practice.to = Number(e.target.value); practiceChanged(); });
$('pr-ramp').addEventListener('change', e => { state.practice.ramp = e.target.checked; if (playing) rampReset(); practiceChanged(); });
$('pr-count').addEventListener('change', e => { state.practice.countIn = e.target.checked; practiceChanged(); });
for (const [id, key] of [['pr-start', 'startPct'], ['pr-step', 'step'], ['pr-every', 'every']]) {
  $(id).addEventListener('change', e => { state.practice[key] = Number(e.target.value); if (playing && key === 'startPct') rampReset(); practiceChanged(); });
}
renderPractice();

// ------------------------------------------------------------------ assignments (academy portal only)
// Teachers send the current arrangement to a student (or all of theirs); students open it to practise.
// Requests go to the portal's student-piano-looper function, which checks the role on every call.
const PORTAL_FN = 'https://azastzjxnzjaloxmnbfd.supabase.co', PORTAL_KEY = 'sb_publishable_BPYP79Lh70nWiwxExhRBvw_dRgVsed7';
let portalAuth;
async function portalCall(body) {
  portalAuth ??= window.AcademyAuth?.createPortalAuth(PORTAL_FN, PORTAL_KEY);
  const s = portalAuth && (await portalAuth.getSession()).data?.session;
  if (!s) throw Object.assign(new Error('برای این کار دوباره وارد پرتال شو.'), { status: 401 });
  const r = await fetch(PORTAL_FN + '/functions/v1/student-piano-looper', { method: 'POST', cache: 'no-store',
    headers: { apikey: PORTAL_KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.message || 'ارتباط برقرار نشد؛ دوباره تلاش کن.'), { status: r.status });
  return j;
}
// window.HamnavazPortal lets the portal page (or a test) provide the call; otherwise the app makes it.
const portal = window.HamnavazPortal || (window.HamnavazAssets ? { call: portalCall } : null);
const tasks = { ctx: null, items: [], busy: false };
const SEEN = STORE + ':seen-assignments';
const seenIds = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { return new Set(); } };
function markSeen(ids) { try { localStorage.setItem(SEEN, JSON.stringify([...new Set([...seenIds(), ...ids])].slice(-200))); } catch {} }
const chordLine = a => a.blocks.map(b => b.bars > 1 ? `${b.chord}×${b.bars}` : b.chord).join(' | ');
const faDate = iso => { try { return new Date(iso).toLocaleDateString('fa-IR', { month: 'long', day: 'numeric', timeZone: 'Asia/Tehran' }); } catch { return ''; } };
function tasksMsg(t) { $('tasks-msg').textContent = t; }

async function tasksLoad() {
  if (!portal || tasks.busy) return;
  tasks.busy = true;
  try {
    tasks.ctx ??= await portal.call({ action: 'assign-ctx' });
    tasks.items = (await portal.call({ action: 'assign-list' })).items || [];
    $('tasks-open').hidden = false;
    const seen = seenIds(), fresh = tasks.ctx.mode === 'student' ? tasks.items.filter(i => !seen.has(i.id)).length : 0;
    $('tasks-badge').hidden = !fresh; $('tasks-badge').textContent = fa(fresh);
    if (!$('tasks').hidden) tasksRender();
  } catch (e) {
    if (!$('tasks').hidden) tasksMsg(e.message);
  } finally { tasks.busy = false; }
}
function tasksRender() {
  const staff = tasks.ctx?.mode === 'staff';
  $('task-send').hidden = !staff;
  $('tasks-title').textContent = staff ? 'تمرین برای هنرجوها' : 'تمرین‌های من';
  if (staff) {
    const p = playStateFor();
    $('task-now').textContent = `${chordLine(p)} · ${p.bpm} BPM · ${PATTERNS[p.pattern]?.short || PATTERNS[p.pattern]?.label || ''}`;
    const sel = $('task-to'), keep = sel.value;
    const opts = [];
    for (const t of tasks.ctx.ownTeachers) {
      const n = tasks.ctx.students.filter(s => s.teacher_id === t.id).length;
      opts.push([`all:${t.id}`, `همهٔ هنرجوهای ${tasks.ctx.ownTeachers.length > 1 || tasks.ctx.admin ? 'استاد ' + t.name : 'من'} (${fa(n)} نفر)`]);
    }
    for (const s of tasks.ctx.students) opts.push([s.id, `${s.name} — ${s.subject}${tasks.ctx.admin ? ' · استاد ' + s.teacher : ''}`]);
    sel.replaceChildren(...opts.map(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; }));
    if (keep && opts.some(o => o[0] === keep)) sel.value = keep;
    $('task-submit').disabled = !opts.length;
    if (!opts.length) tasksMsg('هنرجوی فعالی برای فرستادن تمرین پیدا نشد.');
    const hasMelody = state.score.notes.some(n => !n.rest);
    $('task-melody').disabled = !hasMelody; if (!hasMelody) $('task-melody').checked = false;
  }
  $('tasks-list-title').textContent = staff ? 'فرستاده‌شده‌ها' : '';
  const seen = seenIds(), list = $('task-list');
  list.replaceChildren(...tasks.items.map(it => {
    const d = document.createElement('div');
    d.className = 'task' + (!staff && !seen.has(it.id) ? ' new' : '');
    const b = document.createElement('b'); b.textContent = it.title;
    const sm = document.createElement('small');
    sm.textContent = [staff ? (it.student ? 'برای ' + it.student : 'برای همهٔ هنرجوهای استاد ' + it.teacher) : 'از استاد ' + it.teacher, faDate(it.created_at)].filter(Boolean).join(' · ');
    const c = document.createElement('div'); c.className = 'chords';
    c.textContent = chordLine(it.arrangement) + ` · ${it.arrangement.bpm} BPM`;
    d.append(b, sm);
    if (it.note) { const p = document.createElement('p'); p.textContent = it.note; d.append(p); }
    d.append(c);
    const row = document.createElement('div'); row.className = 'row';
    const open = document.createElement('button'); open.type = 'button'; open.className = 'open'; open.textContent = staff ? 'باز کن' : 'باز کن و تمرین کن';
    open.addEventListener('click', () => tasksApply(it));
    row.append(open);
    if (staff) {
      const del = document.createElement('button'); del.type = 'button'; del.textContent = 'حذف';
      del.addEventListener('click', async () => {
        if (!confirm(`«${it.title}» حذف شود؟ هنرجو دیگر آن را نمی‌بیند.`)) return;
        try { await portal.call({ action: 'assign-delete', id: it.id }); tasksMsg('حذف شد.'); await tasksLoad(); } catch (e) { tasksMsg(e.message); }
      });
      row.append(del);
    }
    d.append(row);
    return d;
  }));
  if (!tasks.items.length) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = staff ? 'هنوز تمرینی نفرستاده‌اید.' : 'هنوز تمرینی از استادت نیامده.'; list.append(p); }
}
// What gets sent: the arrangement the teacher hears now.
function playStateFor() {
  return { blocks: state.blocks.map(b => ({ chord: b.chord, bars: b.bars })), bpm: state.bpm, meter: state.meter, pattern: state.pattern,
    sub: state.sub, dynamics: state.dynamics, pedal: state.pedal };
}
function tasksApply(it) {
  const a = it.arrangement;
  if (playing || starting) stop();
  const blocks = a.blocks.filter(b => parseChord(b.chord));
  if (!blocks.length) { tasksMsg('این تمرین آکورد معتبری ندارد.'); return; }
  commit(() => { state.blocks = blocks.map(b => ({ id: bid(), chord: b.chord, bars: b.bars })); state.sel = 0; }, `تمرین «${it.title}» باز شد.`);
  if (PATTERNS[a.pattern]) state.pattern = a.pattern;
  if (METERS[a.meter]) state.meter = a.meter;
  for (const k of ['sub', 'dynamics', 'pedal']) if (typeof a[k] === 'string') state[k] = a[k];
  setBpm(a.bpm);
  if (a.score?.notes?.length) { scoreCommit({ ...state.score, notes: a.score.notes.map(n => ({ ...n, id: S.newId() })) }, 'ملودی تمرین روی حامل آمد.'); }
  state.source = a.score?.notes?.length ? a.source : 'chords';
  if (a.practice) state.practice = { ...DEFAULT.practice, ...a.practice };
  renderStyle(); renderDock(); renderStaff(); renderNoteTools(); renderPractice(); save();
  markSeen([it.id]);
  $('tasks-badge').hidden = true;
  $('tasks').hidden = true;
  openTab('chords');
  if (a.practice?.range || a.practice?.ramp || a.practice?.countIn) $('practice').open = true;
  hint('grid-hint', `«${it.title}» آماده است؛ Play را بزن.${it.note ? ' یادداشت استاد: ' + it.note : ''}`);
}
$('task-send').addEventListener('submit', async e => {
  e.preventDefault();
  const to = $('task-to').value, title = $('task-title').value.trim();
  if (!title) { tasksMsg('یک عنوان برای تمرین بنویس.'); $('task-title').focus(); return; }
  const arrangement = playStateFor();
  if ($('task-melody').checked) { arrangement.source = state.source === 'chords' ? 'both' : state.source; arrangement.score = { notes: state.score.notes }; }
  if ($('task-practice').checked) arrangement.practice = state.practice;
  const body = { action: 'assign-save', title, note: $('task-note').value.trim(), arrangement };
  if (to.startsWith('all:')) { body.student_id = null; body.teacher_id = to.slice(4); } else body.student_id = to;
  $('task-submit').disabled = true; tasksMsg('در حال فرستادن…');
  try {
    await portal.call(body);
    $('task-title').value = ''; $('task-note').value = '';
    tasksMsg(`فرستاده شد: «${title}» برای ${$('task-to').selectedOptions[0]?.textContent || ''}.`);
    await tasksLoad();
  } catch (err) { tasksMsg(err.message); }
  finally { $('task-submit').disabled = false; }
});
function tasksOpen() {
  if (playing || starting) stop();
  $('tasks').hidden = false; tasksMsg(tasks.ctx ? '' : 'در حال بارگیری…');
  if (tasks.ctx) tasksRender();
  tasksLoad().then(() => { if (tasks.ctx && !$('tasks').hidden) { tasksRender(); if ($('tasks-msg').textContent === 'در حال بارگیری…') tasksMsg(''); } });
  $('tasks-close').focus();
}
const tasksClose = () => { $('tasks').hidden = true; $('tasks-open').focus(); };
$('tasks-open').addEventListener('click', tasksOpen);
$('tasks-close').addEventListener('click', tasksClose);
$('tasks').addEventListener('click', e => { if (e.target.id === 'tasks') tasksClose(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('tasks').hidden) tasksClose(); });
if (portal) { tasksLoad(); setInterval(() => { if (!document.hidden && $('tasks').hidden) tasksLoad(); }, 120000); }
