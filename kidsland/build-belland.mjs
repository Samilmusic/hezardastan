// Builds kidsland/belland.html (the Kidzland bells preview) from belland.original.html, the page
// as it was in public.academy_manager_previews before this change, plus:
//  - real glockenspiel samples (VSCO 2 Community Edition, CC0) embedded as base64 MP3;
//  - three rhythm games: «تکرار کن» (echo), «قطار ضرب» (meter), «کارت ریتم» (reading);
//  - a small fa/en string table for the new games (English is shown next to Persian where it
//    teaches something: rhythm syllables and counting words).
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

// ---- samples: the file names are VSCO's; each sounds two octaves above its name (measured)
const SAMPLES = [['C5', 84.12], ['G5', 91.12], ['C6', 96.15], ['G6', 103.16]];
const glock = SAMPLES.map(([n, midi]) => `[${midi},'${readFileSync(path.join(dir, 'audio', n + '.mp3')).toString('base64')}']`);
swap('<script>/* MIDI pitch, Persian syllable', `<script>/* Glockenspiel: VSCO 2 Community Edition, Percussion/Glock (medium), CC0. [sounding MIDI, MP3 base64] */
globalThis.BELLAND_GLOCK=[${glock.join(',')}];
</script><script>/* MIDI pitch, Persian syllable`);

// ---- level buttons
swap('<small>سطح ۳ · نت‌خوانی</small></span></button>', `<small>سطح ۳ · نت‌خوانی</small></span></button>
<button data-level="3" aria-pressed="false"><span class="icon mint">↺</span><span>تکرار کن<small>ریتم ۱ · گوش و تکرار</small></span></button>
<button data-level="4" aria-pressed="false"><span class="icon sun">⚑</span><span>قطار ضرب<small>ریتم ۲ · ضربِ قوی و ضعیف</small></span></button>
<button data-level="5" aria-pressed="false"><span class="icon rose">▦</span><span>کارت ریتم<small>ریتم ۳ · ریتم‌خوانی</small></span></button>`);

// ---- songs for the new levels. Rhythm words: ta = one beat, titi = two halves, taa = two beats, rest = one beat of silence.
swap(",[14,0,2,'L']]}\n  ]", `,[14,0,2,'L']]},
    {name:'تکرار کن',bpm:80,w:[.17,.11],mode:'echo',call:4,hint:'اول بلز یه ریتم می‌زنه. گوش کن، بعد همون ریتم رو روی هر کلیدی که دوست داری تکرار کن.',chords:[60,67,65,60],
     bars:['ta ta ta ta','ta ta taa','titi ta titi ta','ta rest ta rest','titi titi ta ta','ta titi ta rest']},
    {name:'قطار ضرب',bpm:84,w:[.22,.15],mode:'train',hint:'لوکوموتیو (ضرب اول) روی بلزهای بزرگِ چپ، واگن‌ها روی بلزهای کوچیکِ راست. اول دوضربی، بعد سه‌ضربی، بعد چهارضربی.',chords:[60,67,60,65],
     meters:[2,2,2,2,3,3,3,3,4,4,4,4]},
    {name:'کارت ریتم',bpm:76,w:[.16,.10],mode:'cards',hint:'کارت رو بخون و روی هر کلیدی بزن. «تا» یک ضرب، «تی‌تی» دو تا نصفه، «تا‌آ» دو ضرب، «هیس» سکوت.',chords:[60,65,67,60],
     bars:['ta ta ta ta','ta ta taa','titi ta titi ta','ta rest ta rest','titi titi ta ta','taa ta ta','ta titi rest ta','titi titi titi ta']}
  ]`);

// ---- sound: sampled glockenspiel, two octaves above the written note, nearest sample retuned
swap(`function bell(i,t=ctx.currentTime+.006,vol=.23){
 const [midi]=keys[i];if(recorded.has(i)){wav(recorded.get(i),t,vol*2);return;}
 const f=hz(midi);tone(f,t,.50,vol);tone(f*2.004,t,.23,vol*.24);tone(f*3.98,t,.10,vol*.075);
}`, `// Glockenspiel bars sound two octaves above the written note.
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
}`);
swap('master.connect(safety).connect(ctx.destination);}', 'master.connect(safety).connect(ctx.destination);loadGlock();}');

// ---- grading: an event may accept a group of keys (meter game) or any key (rhythm games)
swap("if(best && best.ev.key===i){", 'if(best && bzAccepts(best.ev,i)){');
swap("if(best){r.wrong++;return 'این یه نت دیگه بود. دوباره امتحان کن.';}",
  "if(best){r.wrong++;return best.ev.keys?bzT(best.ev.strong?'strongHere':'weakHere'):'این یه نت دیگه بود. دوباره امتحان کن.';}");

// ---- sheet: rhythm cards and the meter train
swap(" if(r.mode==='pulse'){sheet.hidden=true;return;}", " if(r.mode==='pulse'){sheet.hidden=true;return;}\n if(r.rhythm){drawRhythm(r);return;}");

// ---- frame: bars of 2, 3 or 4 beats
swap("beatDots.forEach((el,j)=>el.classList.toggle('on',j===((b%4)+4)%4));", 'paintBeats(r,b);');
swap("  else if(b===0)say(r.demo?", "  else if(r.rhythm)bzBeat(r,b);\n  else if(b===0)say(r.demo?");
swap('const bar=Math.min(r.lastBar,Math.max(0,Math.floor(bn/4)));', 'const bar=Math.min(r.lastBar,Math.max(0,barOf(r,bn)));');
swap(`  el.classList.toggle('cue',guided&&i===lead?.key&&i!==target?.key);
  el.classList.toggle('strike-now',guided&&i===target?.key);`, `  const isT=guided&&!!target&&hasKey(target,i), isL=guided&&!!lead&&hasKey(lead,i);
  el.classList.toggle('cue',isL&&!isT);
  el.classList.toggle('strike-now',isT);`);
swap("const ev=guided?(target?.key===i?target:lead?.key===i?lead:null):null;", 'const ev=guided?(isT?target:isL?lead:null):null;');
swap("const hand=ev?HANDS[ev.hand].short:'';", "const hand=ev?.hand?HANDS[ev.hand].short:'';");

// ---- start: plan, bars, calls, metronome accents
swap('const evs=s.notes.map(([beat,key,len,hand],id)=>({beat,key,len,hand,id,t:t0+beat*sec}));',
  'const plan=planOf(s);\n  const evs=plan.notes.map(([beat,key,len,hand,extra],id)=>({beat,key,len,hand,id,t:t0+beat*sec,...(extra||{})}));');
swap('songBeats=last.beat+last.len;', 'songBeats=plan.beats??(last.beat+last.len);');
swap('lastBar:Math.floor(last.beat/4),', 'lastBar:plan.bars?plan.bars.length-1:Math.floor(last.beat/4),bars:plan.bars,rhythm:plan.rhythm,calls:plan.calls||[],');
swap("handGuide.hidden=false;", 'handGuide.hidden=!!r.rhythm;document.body.classList.toggle(\'bz-train\',r.rhythm===\'train\');');
swap("if(b<0||!data[0]||r.mode!=='score')tone(b%4===0?1320:900,t,.047,b<0?.22:.12);",
  "if(b<0||!data[0]||r.mode!=='score')tone((b<0?b%4===0:isDownbeat(r,b))?1320:900,t,.047,b<0?.22:r.rhythm?.09:.12);");
swap('const c=s.chords[Math.floor(b/4)%s.chords.length];', 'const c=s.chords[barOf(r,b)%s.chords.length];');
swap('if(demo)r.events.forEach(ev=>bell(ev.key,ev.t,.3));',
  'if(demo)r.events.forEach(ev=>bell(ev.key,ev.t,.3));\n  r.calls.forEach(c=>bell(c.key,t0+c.beat*sec,.3));');
swap("lane.hidden=r.mode==='score';", "lane.hidden=r.mode==='score'||!!r.rhythm;");
swap('  await audio();\n', '  await audio();await loadGlock();\n');
swap("beatDots.forEach(b=>b.classList.remove('on'));", "beatDots.forEach(b=>{b.classList.remove('on');b.hidden=false;});document.body.classList.remove('bz-train');");

// ---- helpers for the new games (top level of the bells script; names checked unused)
swap('function cleanup(){\n jobStop();sweepPointers.clear();', String.raw`const BZ_LANG=(()=>{try{return localStorage.getItem('belland-lang')==='en'?'en':'fa'}catch{return 'fa'}})();
const BZ_TXT={
 fa:{listen:'👂 گوش کن…',you:'🔔 حالا تو! روی هر کلیدی',card:'کارت',of:'از',start_echo:'اول گوش کن، بعد تکرار کن.',start_train:'لوکوموتیو روی بلز بزرگ، واگن‌ها روی بلز کوچیک.',start_cards:'از روی کارت بزن. هر کلیدی قبوله.',
  meter:n=>'حالا '+['','','دو','سه','چهار'][n]+'‌ضربی! 🚂',strongHere:'ضرب اول قویه! یکی از سه بلزِ بزرگِ چپ رو بزن.',weakHere:'این ضرب ضعیفه. یکی از بلزهای کوچیکِ راست رو بزن.'},
 en:{listen:'👂 Listen…',you:'🔔 Your turn! Any bar',card:'Card',of:'of',start_echo:'Listen first, then play it back.',start_train:'Engine on a big bar, wagons on small bars.',start_cards:'Read the card and play. Any bar is fine.',
  meter:n=>['','','Two','Three','Four'][n]+' beats now! 🚂',strongHere:'Beat one is strong: play a big bar on the left.',weakHere:'That beat is weak: play a small bar on the right.'}};
const bzT=(k,...a)=>{const v=BZ_TXT[BZ_LANG][k]??BZ_TXT.fa[k];return typeof v==='function'?v(...a):v;};
const bzNum=n=>BZ_LANG==='en'?String(n):fa(n);
const BZ_RHY={ta:[[0,1]],titi:[[0,.5],[.5,.5]],taa:[[0,2]],rest:[]};
const BZ_DUR={ta:1,titi:1,taa:2,rest:1};
const BZ_SYL={ta:['تا','ta'],titi:['تی‌تی','ti-ti'],taa:['تا‌آ','ta-a'],rest:['هیس','sh']};
const BZ_COUNT=['one','two','three','four'];
function bzPattern(str){let at=0;const toks=str.split(' ').map(w=>{if(!BZ_DUR[w])throw new Error(w);const tk={w,at};at+=BZ_DUR[w];return tk;});return {toks,beats:at};}
// Turns a song into graded notes, bars and (echo game) the bell's own calls.
function planOf(s){
 if(!['echo','train','cards'].includes(s.mode))return {notes:s.notes};
 const bars=[],notes=[],calls=[];let at=0;
 const add=(pat,role)=>{
  const p=bzPattern(pat),k=bars.length;bars.push({start:at,beats:p.beats,role,toks:p.toks});
  for(const tk of p.toks)for(const [o,len] of BZ_RHY[tk.w]){
   const beat=at+tk.at+o;
   if(role==='listen')calls.push({beat,key:s.call??4});else notes.push([beat,7,len,undefined,{any:true,bar:k}]);
  }
  at+=p.beats;
 };
 if(s.mode==='echo')s.bars.forEach(p=>{add(p,'listen');add(p,'you');});
 if(s.mode==='cards')s.bars.forEach(p=>add(p,'read'));
 if(s.mode==='train')s.meters.forEach(n=>{
  const k=bars.length;bars.push({start:at,beats:n,role:'train'});
  for(let j=0;j<n;j++)notes.push([at+j,j?9:1,1,undefined,{keys:j?[8,9,10]:[0,1,2],strong:!j,bar:k,slot:j}]);
  at+=n;
 });
 return {notes,bars,calls,beats:at,rhythm:s.mode};
}
function barOf(r,bn){if(!r.bars)return Math.floor(bn/4);let k=0;for(let j=0;j<r.bars.length;j++)if(r.bars[j].start<=bn+1e-6)k=j;return k;}
function isDownbeat(r,b){return r.bars?r.bars.some(x=>x.start===b):b%4===0;}
function hasKey(ev,i){return ev.keys?ev.keys.includes(i):!ev.any&&ev.key===i;}
function bzAccepts(ev,i){return !!ev.any||hasKey(ev,i);}
function paintBeats(r,b){
 if(!r.bars||b<0){beatDots.forEach((el,j)=>{el.hidden=false;el.classList.toggle('on',j===((b%4)+4)%4);});return;}
 const bar=r.bars[barOf(r,b)];
 beatDots.forEach((el,j)=>{el.hidden=j>=bar.beats;el.classList.toggle('on',j===b-bar.start);});
}
function bzBeat(r,b){
 const k=barOf(r,b),bar=r.bars[k];
 if(b===0&&r.rhythm!=='echo'){say(bzT('start_'+r.rhythm));return;}
 if(b!==bar.start)return;
 if(r.rhythm==='echo')say(bar.role==='listen'?bzT('listen'):bzT('you'));
 if(r.rhythm==='train'&&k>0&&r.bars[k-1].beats!==bar.beats)say(bzT('meter',bar.beats));
}
function drawRhythm(r){
 const k=r.bar,bar=r.bars[k];sheet.hidden=false;
 const v=svg('svg',{viewBox:'0 0 400 114',role:'img','aria-label':r.rhythm==='train'?bzNum(bar.beats)+'/4':'rhythm '+bzNum(k+1)});
 const evAt=beat=>r.events.find(e=>e.bar===k&&Math.abs(e.beat-beat)<1e-6);
 if(r.rhythm==='train'){
  v.append(svg('text',{x:26,y:52,'text-anchor':'middle','font-size':26,'font-weight':800,fill:'#5a2f7d'},bzNum(bar.beats)));
  v.append(svg('line',{x1:14,x2:38,y1:58,y2:58,stroke:'#5a2f7d','stroke-width':2.5}));
  v.append(svg('text',{x:26,y:84,'text-anchor':'middle','font-size':26,'font-weight':800,fill:'#5a2f7d'},bzNum(4)));
  const W=330/bar.beats;
  v.append(svg('line',{x1:62,x2:62+W*(bar.beats-.5),y1:72,y2:72,stroke:'#6e5576','stroke-width':3}));
  for(let j=0;j<bar.beats;j++){
   const cx=62+W*j+W/2,ev=evAt(bar.start+j),g=svg('g',{class:'note'});
   if(j===0){
    g.append(svg('rect',{class:'car',x:cx-31,y:24,width:62,height:48,rx:9,fill:'#e63824'}));
    g.append(svg('rect',{x:cx+12,y:10,width:12,height:16,rx:3,fill:'#6e2a3a'}));
    g.append(svg('circle',{cx:cx-17,cy:76,r:8,fill:'#3c2853'}),svg('circle',{cx:cx+17,cy:76,r:8,fill:'#3c2853'}));
    g.append(svg('text',{x:cx,y:56,'text-anchor':'middle','font-size':24,'font-weight':900,fill:'#fff'},bzNum(1)));
   }else{
    g.append(svg('rect',{class:'car',x:cx-21,y:42,width:42,height:30,rx:7,fill:'#3b83d9'}));
    g.append(svg('circle',{cx:cx-11,cy:76,r:6,fill:'#3c2853'}),svg('circle',{cx:cx+11,cy:76,r:6,fill:'#3c2853'}));
    g.append(svg('text',{x:cx,y:63,'text-anchor':'middle','font-size':17,'font-weight':800,fill:'#fff'},bzNum(j+1)));
   }
   g.append(svg('text',{x:cx,y:104,'text-anchor':'middle','font-size':14,'font-weight':700,fill:'#6e5576'},BZ_COUNT[j]));
   v.append(g);if(ev)ev.symbol=g;
  }
 }else{
  const label=bar.role==='listen'?bzT('listen'):bar.role==='you'?bzT('you'):bzT('card')+' '+bzNum(k+1)+' '+bzT('of')+' '+bzNum(r.bars.length);
  v.append(svg('text',{x:200,y:15,'text-anchor':'middle','font-size':13,'font-weight':800,fill:bar.role==='listen'?'#2b66cb':'#8a3299',direction:'rtl'},label));
  const W=310/bar.beats,x0=58,y=64;
  v.append(svg('line',{x1:30,x2:392,y1:y,y2:y,stroke:'#cbb6c8','stroke-width':1.4}));
  for(const tk of bar.toks){
   const x=x0+tk.at*W;
   v.append(svg('text',{x:x+(BZ_DUR[tk.w]===2?W/2:0),y:96,'text-anchor':'middle','font-size':14,'font-weight':800,fill:'#5a2f7d'},BZ_SYL[tk.w][0]));
   v.append(svg('text',{x:x+(BZ_DUR[tk.w]===2?W/2:0),y:111,'text-anchor':'middle','font-size':11,fill:'#8b7393'},BZ_SYL[tk.w][1]));
   if(tk.w==='rest'){v.append(svg('path',{d:'M'+(x-4)+' 34l8 10l-7 9l8 10q-10-5-7 8',stroke:'#3c2853','stroke-width':3.2,fill:'none','stroke-linecap':'round','stroke-linejoin':'round'}));continue;}
   const heads=BZ_RHY[tk.w].map(([o])=>x+o*W);
   heads.forEach((hx,j)=>{
    const ev=evAt(bar.start+tk.at+BZ_RHY[tk.w][j][0]),g=svg('g',{class:'note'});
    g.append(svg('ellipse',{cx:hx,cy:y,rx:9,ry:6.5,transform:'rotate(-18 '+hx+' '+y+')',fill:tk.w==='taa'?'#fff5df':'currentColor',stroke:'currentColor','stroke-width':tk.w==='taa'?2.4:1}));
    g.append(svg('line',{x1:hx+8,x2:hx+8,y1:y-2,y2:24,stroke:'currentColor','stroke-width':2.2}));
    v.append(g);if(ev)ev.symbol=g;
   });
   if(heads.length===2)v.append(svg('rect',{x:heads[0]+7,y:22,width:heads[1]-heads[0]+2.2,height:6,fill:'#3c2853'}));
  }
 }
 v.append(svg('line',{x1:394,x2:394,y1:30,y2:82,stroke:'#956d95','stroke-width':2}));
 sheet.append(v);
}
function cleanup(){`);

// ---- styles: six level buttons in one row when there is room; meter-game key groups
swap('</head>', `<style>
@media (min-width:700px){.levels{grid-template-columns:repeat(6,minmax(0,1fr))}.levels button{gap:4px}}
.bz-train #keys .key:nth-child(n+4):nth-child(-n+8){opacity:.38}
#sheet .note .car{transition:filter .08s}
#sheet .note.active .car{stroke:#ffd23f;stroke-width:5;filter:brightness(1.15)}
#sheet .note.hit .car{stroke:#08b58d;stroke-width:4}
#sheet .note.miss .car{opacity:.5}
</style>
</head>`);

swap('بدون حساب و بدون جمع‌آوری اطلاعات هنرجو</footer>', 'بدون حساب و بدون جمع‌آوری اطلاعات هنرجو · صدای بلز: VSCO 2 Community Edition (CC0)</footer>');

writeFileSync(path.join(dir, 'belland.html'), html);
console.log('belland.html', html.length, 'chars');
