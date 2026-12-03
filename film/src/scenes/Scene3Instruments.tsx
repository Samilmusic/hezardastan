import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop, CamState, Dust} from '../three/stage';
import {Stage3D} from '../ui/Stage3D';
import {Obj3D} from '../ui/World3D';
import {Display, Phone, Shot, phoneH} from '../ui/Panels';
import {Tagline} from '../ui/Tagline';
import {SH} from '../lib/shots';
import {C, FONT_DISPLAY, FONT_TEXT} from '../lib/theme';
import {env, useAssets} from '../lib/assets';
import {clamp, hash, noise1, seg, tw} from '../lib/math';

/**
 * Scene 3 — discovering an instrument. Each instrument arrives on its own sound; names, families and
 * the short lines under them are the website's own copy (content/instruments.json). Local 0 = film 25.0 s.
 */
type Inst = {slug: string; name: string; family: string; tag: string; at: number; wipe: 'keys' | 'bow' | 'strings' | 'breath' | 'hammers'; ar: number; rot: number};
export const INSTRUMENTS: Inst[] = [
  {slug: 'piano', name: 'پیانو', family: 'کلاویه‌ای', tag: '', at: 0.0, wipe: 'keys', ar: 1000 / 931, rot: 0},
  {slug: 'violin', name: 'ویولن', family: 'آرشه‌ای', tag: '', at: 3.0, wipe: 'bow', ar: 552 / 913, rot: 12},
  {slug: 'tar', name: 'تار', family: 'زهی', tag: '', at: 5.5, wipe: 'strings', ar: 607 / 1100, rot: 10},
  {slug: 'ney', name: 'نی', family: 'بادی', tag: '', at: 8.0, wipe: 'breath', ar: 441 / 1100, rot: 24},
  {slug: 'santoor', name: 'سنتور', family: 'زهی', tag: '', at: 10.5, wipe: 'hammers', ar: 1000 / 492, rot: -4},
];
const END = 13.0, DUR = 2.5;

/** Transition wipes drawn from the instruments themselves. p: 0→1 across the cut (0.5 = fully covered). */
export const Wipe: React.FC<{kind: Inst['wipe']; p: number; w: number; h: number}> = ({kind, p, w, h}) => {
  if (p <= 0 || p >= 1) return null;
  const cover = (d: number) => (p < 0.5 ? tw(p, d * 0.18, d * 0.18 + 0.32, 'power3.inOut') : 1 - tw(p, 0.5 + d * 0.18, 0.82 + d * 0.18, 'power3.inOut'));
  const edge = `inset 0 0 0 ${Math.max(1, h * 0.0012)}px rgba(216,165,69,0.5)`;
  if (kind === 'keys') { const n = 16; return <>{Array.from({length: n}, (_, i) => { const c = cover(i / n), black = i % 7 === 1 || i % 7 === 3 || i % 7 === 5; return <div key={i} style={{position: 'absolute', left: (i / n) * w, width: w / n + 1, top: p < 0.5 ? 0 : undefined, bottom: p < 0.5 ? undefined : 0, height: c * h, background: black ? 'linear-gradient(180deg,#050403,#16100b)' : 'linear-gradient(180deg,#0d0a07,#241a11)', boxShadow: edge}}/>; })}</>; }
  if (kind === 'bow') { const c = tw(p, 0, 1, 'power2.inOut'), x = -0.6 + c * 2.2; return <div style={{position: 'absolute', left: x * w - w * 0.45, top: -h * 0.3, width: w * 0.9, height: h * 1.6, transform: 'rotate(18deg)', background: 'linear-gradient(90deg, transparent, #070504 30%, #070504 70%, transparent)', borderRight: 'none'}}><div style={{position: 'absolute', left: '50%', top: 0, bottom: 0, width: Math.max(2, h * 0.003), background: `linear-gradient(180deg, transparent, ${C.goldHi}, transparent)`, boxShadow: `0 0 ${h * 0.03}px ${C.gold}`}}/></div>; }
  if (kind === 'strings') { const n = 6; return <>{Array.from({length: n}, (_, i) => { const c = cover(i / n); return <div key={i} style={{position: 'absolute', top: (i / n) * h, height: h / n + 1, left: i % 2 ? undefined : 0, right: i % 2 ? 0 : undefined, width: c * w, background: '#080604', borderTop: `${Math.max(1, h * 0.0014)}px solid rgba(246,220,154,0.85)`}}/>; })}</>; }
  if (kind === 'breath') { const c = cover(0); return <AbsoluteFill style={{background: `radial-gradient(ellipse ${40 + c * 120}% ${30 + c * 110}% at 30% 50%, rgba(8,6,4,${c}) 40%, rgba(8,6,4,${c * 0.6}) 70%, transparent 100%)`, backdropFilter: `blur(${c * h * 0.02}px)`}}/>; }
  const n = 9; return <>{Array.from({length: n}, (_, i) => { const c = cover(hash(i * 3.1)); return <div key={i} style={{position: 'absolute', left: (i / n) * w, width: w / n + 1, top: (1 - c) * h * 0.5, height: c * h, background: 'linear-gradient(180deg,#0b0806,#1b130c)', boxShadow: edge, clipPath: 'polygon(8% 0, 92% 0, 100% 100%, 0 100%)'}}/>; })}</>;
};

/** Strings of light across the frame that ring with every note of the score. */
const Strings: React.FC<{t: number; w: number; h: number; hits: number[]; alpha: number}> = ({t, w, h, hits, alpha}) => {
  if (alpha <= 0) return null;
  const n = 6, pts = 90;
  return <svg width={w} height={h} style={{position: 'absolute', inset: 0, opacity: alpha, mixBlendMode: 'screen'}}>
    {Array.from({length: n}, (_, i) => {
      const y0 = h * (0.83 + i * 0.022); let amp = 0, ph = 0;
      hits.forEach((ht, k) => { if (k % n === i || (k + 3) % n === i) { const d = t - ht; if (d >= 0 && d < 2.2) { const a = Math.exp(-d * 2.6) * (k % n === i ? 1 : 0.4); if (a > amp) { amp = a; ph = d; } } } });
      const A = amp * h * 0.012, fr = 34 + i * 7;
      let d = ''; for (let k = 0; k <= pts; k++) { const x = k / pts, y = y0 + Math.sin(Math.PI * x) * Math.sin(ph * fr) * A * (1 + 0.4 * Math.sin(Math.PI * 3 * x + ph * 20)); d += `${k ? 'L' : 'M'}${(x * w).toFixed(1)} ${y.toFixed(2)}`; }
      return <path key={i} d={d} fill="none" stroke={`rgba(246,214,140,${0.16 + amp * 0.8})`} strokeWidth={h * (0.0007 + i * 0.00022) * (1 + amp)} style={{filter: amp > 0.05 ? `drop-shadow(0 0 ${h * 0.004 * amp}px ${C.gold})` : undefined}}/>;
    })}
  </svg>;
};

export const Scene3Instruments: React.FC = () => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig(); const t = f / 60, aspect = width / height;
  const {analysis} = useAssets();
  const hits = analysis.events.filter(e => e.type === 'note' && e.t >= 25 && e.t < 40.5).map(e => e.t - 25);
  const beat = env(analysis.rms, t + 25);
  const cam: CamState = {pos: [noise1(t * 0.25, 1) * 0.05, 0.05 + noise1(t * 0.2, 2) * 0.03, 8.4 - seg(t, 12.6, 15.6) * 0.6], look: [0, 0, 0], fov: 30};
  const phIn = tw(t, END - 0.15, END + 0.9, 'power3.out');
  const u = height;
  return <Stage3D cam={cam}
    gl={<>
      <Backdrop time={t + 25} aspect={aspect} glow={[0.3, 0.52]} glowCol="#c8873a" glowI={0.32 + beat * 0.1} shafts={0.35} fog={0.3} fogCol="#21160e" top="#020201" bottom="#080504"/>
      <Dust time={t + 25} h={height} focus={8} count={1300} size={1.2} alpha={0.8} center={[0, 0.2, 3]} box={[13, 6, 9]} pulse={beat}/>
    </>}
    over={<>
      {INSTRUMENTS.map((ins, i) => {
        const a = ins.at, b = i < INSTRUMENTS.length - 1 ? INSTRUMENTS[i + 1].at : END; if (t < a - 0.3 || t > b + 0.3) return null;
        const inn = tw(t, a, a + 0.75, 'power3.out'), out = seg(t, b - 0.02, b), life = (t - a) / DUR;
        const ih = u * (ins.ar > 1.5 ? 0.42 : 0.74), iw = ih * ins.ar;
        return <AbsoluteFill key={ins.slug} style={{opacity: 1 - out}}>
          {/* the instrument itself — the site's own photograph, floating in the dark */}
          <div style={{position: 'absolute', left: width * 0.295 - iw / 2, top: height * 0.47 - ih / 2, width: iw, height: ih, transform: `translateY(${(1 - inn) * u * 0.05 - life * u * 0.012}px) rotate(${ins.rot + (1 - inn) * 5 + life * 1.2}deg) scale(${0.94 + inn * 0.06 + life * 0.03})`, opacity: inn, filter: `drop-shadow(0 ${u * 0.02}px ${u * 0.04}px rgba(0,0,0,0.8)) drop-shadow(0 0 ${u * 0.05}px rgba(216,165,69,${0.22 + beat * 0.12})) blur(${(1 - inn) * u * 0.012}px)`}}>
            <Img src={staticFile(`instruments/${ins.slug}.webp`)} style={{width: '100%', height: '100%'}}/>
          </div>
          <div style={{position: 'absolute', right: width * 0.085, top: height * 0.2, direction: 'rtl', textAlign: 'right'}}>
            <div style={{fontFamily: FONT_TEXT, fontWeight: 300, fontSize: u * 0.026, color: C.gold, opacity: tw(t, a + 0.15, a + 0.8) * 0.9, letterSpacing: 0}}>سازهای {ins.family}</div>
            <div style={{fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: u * 0.19, lineHeight: 1.35, backgroundImage: `linear-gradient(180deg, ${C.goldHi}, ${C.gold} 55%, ${C.goldDeep})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', transform: `translateX(${(1 - inn) * u * 0.06}px)`, opacity: inn, filter: `blur(${(1 - inn) * u * 0.01}px)`}}>{ins.name}</div>
          </div>
        </AbsoluteFill>;
      })}
      <Strings t={t} w={width} h={height} hits={hits} alpha={seg(t, 0.2, 0.8) * (1 - seg(t, END - 0.3, END + 0.3))}/>
      {INSTRUMENTS.map((ins, i) => i > 0 && <Wipe key={i} kind={ins.wipe} p={seg(t, ins.at - 0.4, ins.at + 0.4)} w={width} h={height}/>)}
      <Tagline text="از اولین نت، تا ساختن یک آینده" t={t} inAt={END + 0.25} outAt={END + 2.1} y={0.9} size={0.046}/>
    </>}>
    {/* the real page of each instrument on a floating display */}
    {INSTRUMENTS.map((ins, i) => {
      const a = ins.at, b = i < INSTRUMENTS.length - 1 ? INSTRUMENTS[i + 1].at : END; if (t < a - 0.2 || t > b + 0.2) return null;
      const inn = tw(t, a + 0.1, a + 0.95, 'power3.out'), out = seg(t, b - 0.02, b), life = (t - a) / DUR;
      return <Obj3D key={ins.slug} pos={[1.55 + (1 - inn) * 0.5, -0.72 - (1 - inn) * 0.15, 0.4 + life * 0.25]} rot={[0.02, -0.34 + life * 0.06, 0]} w={1920} h={1080} worldW={2.5} opacity={inn * (1 - out)}>
        <Display w={1920} h={1080} sheen={0.2 + life * 0.5}><Shot id={SH.inst[ins.slug]} w={1920 - 30} h={1080 - 30} scroll={life * 0.12}/></Display>
      </Obj3D>;
    })}
    {/* the same journey in the palm of a hand */}
    {SH.instMobile.map((id, i) => { const k = i - 1, a = tw(t, END + i * 0.12, END + 1.0 + i * 0.12, 'power3.out'), pw = 620; return <Obj3D key={id + i} pos={[k * 1.55, -0.02 + (1 - a) * -1.4 + Math.sin(t * 1.1 + i) * 0.02, k === 0 ? 0.5 : 0]} rot={[0, -k * 0.38 + (t - END) * 0.05, 0]} w={pw} h={phoneH(pw)} worldW={1.22} opacity={seg(t, END + i * 0.12, END + 0.4 + i * 0.12) * phIn}>
      <Phone w={pw} sheen={0.2 + (t - END) * 0.2 + i * 0.2}>{(sw, sh) => <Shot id={id} w={sw} h={sh} scroll={(t - END) * 0.03}/>}</Phone>
    </Obj3D>; })}
  </Stage3D>;
};
