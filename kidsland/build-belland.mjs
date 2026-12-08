// Builds kidsland/belland.html (the Kidzland bells preview) from belland.original.html, the page
// as it was in public.academy_manager_previews before these changes, plus:
//  - real glockenspiel samples (VSCO 2 Community Edition, CC0) embedded as base64 MP3;
//  - song levels for ages 4–8: well-known public-domain tunes whose notes fall onto the bells,
//    over a synthesized backing band (drums, bass, chords) and a soft guide melody. A song can
//    instead name a real recording in `backing` (an absolute URL the page may fetch).
// node kidsland/build-belland.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
let html = readFileSync(path.join(dir, 'belland.original.html'), 'utf8');

function swap(from, to) {
  const n = html.split(from).length - 1;
  if (n !== 1) throw new Error(`expected one match, found ${n}: ${from.slice(0, 80)}`);
  html = html.replace(from, () => to);
}

// ---- songs. Melody: note letter (C D E F G A B; ' = upper octave), then length in beats; r = rest.
// '|' marks a 4/4 bar and is checked. Keys run C4…F5 written (index 0…10), no sharps or flats.
const KEY = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6, "C'": 7, "D'": 8, "E'": 9, "F'": 10 };
function melody(text) {
  const notes = []; let beat = 0;
  text.split('|').forEach((bar, i) => {
    const start = beat;
    for (const tok of bar.trim().split(/\s+/)) {
      const m = /^([A-G]'?|r)([\d.]+)$/.exec(tok);
      if (!m || (m[1] !== 'r' && KEY[m[1]] === undefined)) throw new Error('bad token ' + tok);
      const len = Number(m[2]);
      if (m[1] !== 'r') notes.push([beat, KEY[m[1]], len]);
      beat += len;
    }
    if (beat - start !== 4) throw new Error(`bar ${i + 1} has ${beat - start} beats: ${bar}`);
  });
  return notes;
}
const hotCross = 'E1 D1 C2 | E1 D1 C2 | C1 C1 C1 C1 | D1 D1 D1 D1 | E1 D1 C2';
const mary = 'E1 D1 C1 D1 | E1 E1 E2 | D1 D1 D2 | E1 G1 G2 | E1 D1 C1 D1 | E1 E1 E1 E1 | D1 D1 E1 D1 | C4';
const jingle = 'E1 E1 E2 | E1 E1 E2 | E1 G1 C1.5 D.5 | E4 | F1 F1 F1.5 F.5 | F1 E1 E1 E1 | E1 D1 D1 E1 | D2 G2 | '
  + 'E1 E1 E2 | E1 E1 E2 | E1 G1 C1.5 D.5 | E4 | F1 F1 F1 F1 | F1 E1 E1 E1 | G1 G1 F1 D1 | C4';
const ode = 'E1 E1 F1 G1 | G1 F1 E1 D1 | C1 C1 D1 E1 | E1.5 D.5 D2 | E1 E1 F1 G1 | G1 F1 E1 D1 | C1 C1 D1 E1 | D1.5 C.5 C2';
const SONGS = [
  { level: 3, after: 0, icon: 'sun', glyph: '🍞', name: 'نونِ داغ', en: 'Hot Cross Buns', bpm: 84, w: [.36, .24], chords: ['C', 'C', 'C', 'G', 'C'],
    hint: 'فقط سه کلید: می، رِ، دو. نت‌ها از بالا میان؛ وقتی به خط طلایی رسیدن بزن.', melody: hotCross + ' | ' + hotCross },
  { level: 4, after: 0, icon: 'mint', glyph: '🐑', name: 'بره کوچولو', en: 'Little Lamb', bpm: 92, w: [.34, .22], chords: ['C', 'C', 'G', 'C', 'C', 'C', 'G', 'C'],
    hint: 'آهنگِ بره کوچولو با چهار کلید. با آهنگ همراه شو و نت‌ها رو روی خط بگیر.', melody: mary + ' | ' + mary },
  { level: 5, after: 1, icon: 'rose', glyph: '🔔', name: 'زنگوله‌ها', en: 'Jingle Bells', bpm: 100, w: [.30, .20],
    chords: ['C', 'C', 'C', 'C', 'F', 'C', 'D7', 'G7', 'C', 'C', 'C', 'C', 'F', 'C', 'G7', 'C'],
    hint: 'آهنگِ زنگوله‌ها! بلز دقیقاً برای همین آهنگ ساخته شده. با ضرب بزن.', melody: jingle },
  { level: 6, after: 1, icon: 'sun', glyph: '✨', name: 'سرودِ شادی', en: 'Ode to Joy', bpm: 92, w: [.30, .20], chords: ['C', 'G', 'C', 'G', 'C', 'G', 'C', 'G'],
    hint: 'سرودِ شادیِ بتهوون. آروم و قشنگ، نت‌به‌نت با آهنگ بزن.', melody: ode },
];

// ---- samples: the file names are VSCO's; each sounds two octaves above its name (measured)
const SAMPLES = [['C5', 84.12], ['G5', 91.12], ['C6', 96.15], ['G6', 103.16]];
const glock = SAMPLES.map(([n, midi]) => `[${midi},'${readFileSync(path.join(dir, 'audio', n + '.mp3')).toString('base64')}']`);
swap('<script>/* MIDI pitch, Persian syllable', `<script>/* Glockenspiel: VSCO 2 Community Edition, Percussion/Glock (medium), CC0. [sounding MIDI, MP3 base64] */
globalThis.BELLAND_GLOCK=[${glock.join(',')}];
</script><script>/* MIDI pitch, Persian syllable`);

// ---- level buttons: easy songs right after «ضربِ ماه», the harder ones after «آهنگِ ستاره‌ها»
const button = s => `\n<button data-level="${s.level}" aria-pressed="false"><span class="icon ${s.icon}">${s.glyph}</span><span>${s.name}<small dir="ltr">${s.en}</small></span></button>`;
swap('<small>سطح ۱ · تمرین دو دست</small></span></button>', '<small>سطح ۱ · تمرین دو دست</small></span></button>' + SONGS.filter(s => s.after === 0).map(button).join(''));
swap('<small>سطح ۲ · رنگ و نت</small></span></button>', '<small>سطح ۲ · رنگ و نت</small></span></button>' + SONGS.filter(s => s.after === 1).map(button).join(''));
// records are stored per level number, so read them by data-level, not by button position
swap("controls.forEach((b,i)=>{const s=b.querySelector('small');", "controls.forEach(b=>{const i=Number(b.dataset.level),s=b.querySelector('small');");

const songData = SONGS.sort((a, b) => a.level - b.level).map(s =>
  `    ${JSON.stringify({ name: s.name, en: s.en, bpm: s.bpm, w: s.w, mode: 'song', hint: s.hint, chords: s.chords, notes: melody(s.melody) })}`);
swap(",[14,0,2,'L']]}\n  ]", `,[14,0,2,'L']]},
    // Songs (mode 'song'): falling notes, no staff, backing band unless \`backing\` names a recording.
${songData.join(',\n')}
  ]`);

// ---- sound: sampled glockenspiel, two octaves above the written note, nearest sample retuned
swap(`function bell(i,t=ctx.currentTime+.006,vol=.23){
 const [midi]=keys[i];if(recorded.has(i)){wav(recorded.get(i),t,vol*2);return;}
 const f=hz(midi);tone(f,t,.50,vol);tone(f*2.004,t,.23,vol*.24);tone(f*3.98,t,.10,vol*.075);
}`, String.raw`// Glockenspiel bars sound two octaves above the written note.
const BZ_UP=24, bzGlock=[];let bzGlockLoad=null;
function bzOnset(buf){const d=buf.getChannelData(0);for(let j=0;j<d.length;j++)if(Math.abs(d[j])>.02)return Math.max(0,j/buf.sampleRate-.002);return 0;}
function loadGlock(){
 if(!bzGlockLoad)bzGlockLoad=Promise.all((globalThis.BELLAND_GLOCK||[]).map(([m,b64])=>{
   const bin=atob(b64),bytes=new Uint8Array(bin.length);for(let j=0;j<bin.length;j++)bytes[j]=bin.charCodeAt(j);
   return new Promise((ok,no)=>{const p=ctx.decodeAudioData(bytes.buffer,ok,no);if(p&&p.catch)p.catch(no);})
    .then(buf=>({m,buf,off:bzOnset(buf)})).catch(()=>null);
 })).then(list=>{list.forEach(x=>{if(x)bzGlock.push(x)});bzGlock.sort((a,b)=>a.m-b.m);});
 return bzGlockLoad;
}
function bell(i,t=ctx.currentTime+.006,vol=.23){
 const [midi]=keys[i];if(recorded.has(i)){wav(recorded.get(i),t,vol*2);return;}
 const m=midi+BZ_UP;
 let s=null;for(const x of bzGlock)if(!s||Math.abs(x.m-m)<Math.abs(s.m-m))s=x;
 if(s){
  const src=ctx.createBufferSource(),g=ctx.createGain();
  src.buffer=s.buf;src.playbackRate.value=2**((m-s.m)/12)*(1+(Math.random()-.5)*.003);
  g.gain.value=vol*1.9*(.9+Math.random()*.2);src.connect(g).connect(master);
  jobs.add(src);src.onended=()=>jobs.delete(src);src.start(t,s.off);return;
 }
 // Until the samples are decoded: a struck free bar (partials 1, 2.76, 5.40), not a sine.
 const f=hz(m);tone(f,t,1.1,vol*.8);tone(f*2.756,t,.32,vol*.22);tone(f*5.404,t,.09,vol*.08);
}
// ---- backing band for songs: kick, clap, shaker, bass and soft chords, on the audio clock
let bzNoiseBuf=null;
function bzNoise(){if(!bzNoiseBuf){bzNoiseBuf=ctx.createBuffer(1,ctx.sampleRate*.5|0,ctx.sampleRate);const d=bzNoiseBuf.getChannelData(0);for(let j=0;j<d.length;j++)d[j]=Math.random()*2-1;}return bzNoiseBuf;}
function bzHit(t,len,vol,type,freq){
 const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
 s.buffer=bzNoise();f.type=type;f.frequency.value=freq;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+len);
 s.connect(f).connect(g).connect(master);tracked(s,t,t+len+.02);
}
function bzKick(t){
 const o=ctx.createOscillator(),g=ctx.createGain();
 o.frequency.setValueAtTime(130,t);o.frequency.exponentialRampToValueAtTime(42,t+.13);
 g.gain.setValueAtTime(.42,t);g.gain.exponentialRampToValueAtTime(.0001,t+.28);
 o.connect(g).connect(master);tracked(o,t,t+.3);
}
const BZ_ROOT={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function bzChord(name){
 const m=/^([A-G])(m?)(7?)$/.exec(name||'C')||['','C','',''];const root=BZ_ROOT[m[1]];
 const notes=[root,root+(m[2]?3:4),root+7,...(m[3]?[root+10]:[])].map(n=>{n+=48;while(n<55)n+=12;while(n>67)n-=12;return n;});
 return {root,notes};
}
function bzBacking(s,t0,sec,songBeats){
 const beats=Math.ceil(songBeats/4)*4;
 for(let b=0;b<beats;b++){
  const t=t0+b*sec,pos=b%4,ch=bzChord(s.chords[Math.floor(b/4)%s.chords.length]),last=b>=beats-4;
  if(last&&pos>0)continue;                                   // the final bar: one chord and let it ring
  if(pos===0||pos===2)bzKick(t);
  if(pos===1||pos===3)bzHit(t,.11,.10,'bandpass',1700);
  bzHit(t,.035,.028,'highpass',7500);bzHit(t+sec/2,.03,.018,'highpass',7500);
  if(pos===0||pos===2)tone(hz(36+ch.root+(pos===2?7:0)),t,sec*(last?3.5:1.7),.17,'triangle');
  if(pos===0||pos===2)ch.notes.forEach(n=>tone(hz(n),t+.01,sec*(last?3.8:1.6),.032,'triangle'));
 }
}`);
swap('master.connect(safety).connect(ctx.destination);}', 'master.connect(safety).connect(ctx.destination);loadGlock();}');

// ---- songs: falling notes only (no staff, no hand labels); no metronome over the band
swap(" if(r.mode==='pulse'){sheet.hidden=true;return;}", " if(r.mode==='pulse'||r.mode==='song'){sheet.hidden=true;return;}");
swap("const hand=ev?HANDS[ev.hand].short:'';", "const hand=ev?.hand?HANDS[ev.hand].short:'';");
swap("hand.textContent=HANDS[ev.hand].short;", "hand.textContent=ev.hand?HANDS[ev.hand].short:'';");
swap("handGuide.hidden=false;", "handGuide.hidden=r.mode==='song';document.body.classList.toggle('bz-song',r.mode==='song');");
swap("if(b<0||!data[0]||r.mode!=='score')tone(", "if(b<0||(r.mode!=='song'&&(!data[0]||r.mode!=='score')))tone(");
swap('if(b>=0&&!data[0]){', "if(b>=0&&!data[0]&&r.mode!=='song'){");
swap('if(demo)r.events.forEach(ev=>bell(ev.key,ev.t,.3));', `if(r.mode==='song'&&!data[0])bzBacking(s,t0,sec,songBeats);
  // a soft guide melody keeps the song musical even when a note is missed
  if(r.mode==='song'&&!demo)r.events.forEach(ev=>bell(ev.key,ev.t,.05));
  if(demo)r.events.forEach(ev=>bell(ev.key,ev.t,.3));`);
swap("else if(b===0)say(r.demo?", "else if(b===0&&r.mode==='song')say(r.demo?'گوش کن و آهنگ رو یاد بگیر 🎵':'نت‌ها دارن میان! وقتی به خط طلایی رسیدن، همون رنگ رو بزن 🎵');\n  else if(b===0)say(r.demo?");
swap('  await audio();\n', '  await audio();await loadGlock();\n');
swap("beatDots.forEach(b=>b.classList.remove('on'));", "beatDots.forEach(b=>b.classList.remove('on'));document.body.classList.remove('bz-song');");

// ---- styles: all level buttons in one row when there is room; bigger falling notes in songs
swap('</head>', `<style>
@media (min-width:700px){.levels{grid-template-columns:repeat(7,minmax(0,1fr))}.levels .icon{display:none}.levels button,.levels button[aria-pressed=true]{justify-content:center;text-align:center}}
.levels small[dir=ltr]{font-family:system-ui,sans-serif}
.bz-song .chip{width:34px;height:34px;font-size:13px}
</style>
</head>`);

swap('بدون حساب و بدون جمع‌آوری اطلاعات هنرجو</footer>', 'بدون حساب و بدون جمع‌آوری اطلاعات هنرجو · صدای بلز: VSCO 2 Community Edition (CC0) · آهنگ‌ها: ملودی‌های قدیمیِ آزاد (public domain)</footer>');

writeFileSync(path.join(dir, 'belland.html'), html);
console.log('belland.html', html.length, 'chars;', SONGS.map(s => `${s.en}: ${melody(s.melody).length} notes`).join(', '));
