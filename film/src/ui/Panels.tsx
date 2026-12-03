import React from 'react';
import {Img, staticFile} from 'remotion';
import {C} from '../lib/theme';
import {useAssets, Capture} from '../lib/assets';
import {clamp, tw} from '../lib/math';

export const capUrl = (c: Capture) => staticFile(`captures/${c.file}`);

/** A real captured screen from the academy's website. `scroll` (0…1) pans tall full-page captures. */
export const Shot: React.FC<{id: string; w: number; h: number; scroll?: number; zoom?: number; origin?: [number, number]; style?: React.CSSProperties; fade?: number}> = ({id, w, h, scroll = 0, zoom = 1, origin = [0.5, 0.5], style, fade = 1}) => {
  const {captures} = useAssets(); const c = captures[id];
  if (!c) return <div style={{width: w, height: h, background: '#1a120c', color: '#f55', fontSize: w * 0.03, display: 'flex', alignItems: 'center', justifyContent: 'center', ...style}}>missing: {id}</div>;
  const ih = (w * c.h) / c.w, maxScroll = Math.max(0, ih - h);
  return <div style={{width: w, height: h, overflow: 'hidden', position: 'relative', background: '#0b0806', ...style}}>
    <Img src={capUrl(c)} style={{position: 'absolute', left: 0, top: -scroll * maxScroll, width: w, height: ih, transformOrigin: `${origin[0] * 100}% ${scroll * maxScroll + origin[1] * h}px`, transform: `scale(${zoom})`, opacity: fade}}/>
  </div>;
};
/** Cross-dissolve through a sequence of stills taken from the same viewport (real interaction steps). */
export const ShotSeq: React.FC<{ids: string[]; at: number[]; t: number; w: number; h: number; dur?: number; scroll?: number; zoom?: number; origin?: [number, number]}> = ({ids, at, t, w, h, dur = 0.35, ...rest}) => (
  <div style={{width: w, height: h, position: 'relative'}}>
    {ids.map((id, i) => { const a = i === 0 ? 1 : tw(t, at[i], at[i] + dur, 'power2.out'); const hidden = i < ids.length - 1 && t > at[i + 1] + dur; return a > 0 && !hidden ? <Shot key={id + i} id={id} w={w} h={h} fade={a} style={{position: 'absolute', inset: 0, background: i ? 'transparent' : undefined}} {...rest}/> : null; })}
  </div>
);

/** A region of a captured screen (e.g. the assistant panel of a desktop portal capture), cross-dissolved through interaction steps. */
export const CropSeq: React.FC<{ids: string[]; at: number[]; t: number; rect: [number, number, number, number]; w: number; dur?: number}> = ({ids, at, t, rect, w, dur = 0.35}) => {
  const {captures} = useAssets(); const k = w / rect[2], h = rect[3] * k;
  return <div style={{width: w, height: h, position: 'relative', overflow: 'hidden', background: '#f3ead9'}}>
    {ids.map((id, i) => { const c = captures[id]; const a = i === 0 ? 1 : tw(t, at[i], at[i] + dur, 'power2.out'); const hidden = i < ids.length - 1 && t > at[i + 1] + dur;
      if (!c) return <div key={id} style={{position: 'absolute', inset: 0, color: '#f33', fontSize: w * 0.05}}>missing: {id}</div>;
      return a > 0 && !hidden ? <Img key={id + i} src={capUrl(c)} style={{position: 'absolute', left: -rect[0] * k, top: -rect[1] * k, width: c.w * k, height: c.h * k, opacity: a}}/> : null; })}
  </div>;
};

/** Premium floating display: thin dark-metal bezel, gold hairline, glass sheen that travels with the camera. */
export const Display: React.FC<{w: number; h: number; children: React.ReactNode; sheen?: number; glow?: number; bezel?: number; radius?: number; dim?: number}> = ({w, h, children, sheen = 0.5, glow = 0.5, bezel, radius, dim = 0}) => {
  const b = bezel ?? w * 0.008, r = radius ?? w * 0.014;
  return <div style={{width: w, height: h, position: 'relative', borderRadius: r, padding: b, boxSizing: 'border-box', background: 'linear-gradient(145deg, #2a2019, #0c0907 40%, #1b140f)', boxShadow: `0 0 0 ${Math.max(1, w * 0.0007)}px rgba(216,165,69,0.55), 0 ${w * 0.03}px ${w * 0.09}px rgba(0,0,0,0.75), 0 0 ${w * 0.12}px rgba(216,165,69,${0.16 * glow})`}}>
    <div style={{width: '100%', height: '100%', borderRadius: r - b * 0.6, overflow: 'hidden', position: 'relative'}}>
      {children}
      <div style={{position: 'absolute', inset: 0, background: `linear-gradient(${115 + sheen * 30}deg, rgba(255,255,255,0) ${30 + sheen * 30}%, rgba(255,236,200,${0.07}) ${42 + sheen * 30}%, rgba(255,255,255,0) ${54 + sheen * 30}%)`, pointerEvents: 'none'}}/>
      {dim > 0 && <div style={{position: 'absolute', inset: 0, background: `rgba(3,2,1,${dim})`}}/>}
    </div>
  </div>;
};

/** Premium phone: machined frame, dynamic island, glass. Screen area is w×h minus the bezel. */
export const Phone: React.FC<{w: number; children: (sw: number, sh: number) => React.ReactNode; sheen?: number; glow?: number; dim?: number}> = ({w, children, sheen = 0.5, glow = 0.5, dim = 0}) => {
  const b = w * 0.034, sw = w - b * 2, sh = (sw * 844) / 390, h = sh + b * 2, r = w * 0.15;
  return <div style={{width: w, height: h, position: 'relative', borderRadius: r, padding: b, boxSizing: 'border-box', background: 'linear-gradient(135deg, #5d4a2e, #17110c 18%, #0a0705 50%, #2b2117 85%, #7a6238)', boxShadow: `inset 0 0 ${w * 0.01}px rgba(255,220,160,0.5), 0 ${w * 0.06}px ${w * 0.2}px rgba(0,0,0,0.8), 0 0 ${w * 0.3}px rgba(216,165,69,${0.14 * glow})`}}>
    <div style={{width: sw, height: sh, borderRadius: r - b, overflow: 'hidden', position: 'relative', background: '#000'}}>
      {children(sw, sh)}
      <div style={{position: 'absolute', left: '50%', top: sw * 0.028, width: sw * 0.3, height: sw * 0.085, marginLeft: -sw * 0.15, borderRadius: sw * 0.05, background: '#000'}}/>
      <div style={{position: 'absolute', inset: 0, background: `linear-gradient(${110 + sheen * 40}deg, rgba(255,255,255,0) ${25 + sheen * 35}%, rgba(255,236,200,0.08) ${40 + sheen * 35}%, rgba(255,255,255,0) ${55 + sheen * 35}%)`}}/>
      {dim > 0 && <div style={{position: 'absolute', inset: 0, background: `rgba(3,2,1,${dim})`}}/>}
    </div>
  </div>;
};
export const phoneH = (w: number) => ((w - w * 0.068) * 844) / 390 + w * 0.068;

/** A hand-guided cursor: eased travel between waypoints, a soft press and a golden ripple on click. */
export const Cursor: React.FC<{t: number; path: {t: number; x: number; y: number; click?: boolean}[]; size: number; show?: [number, number]}> = ({t, path, size, show}) => {
  let x = path[0].x, y = path[0].y;
  for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1]; if (t >= a.t) { const p = tw(t, a.t + (b.t - a.t) * 0.12, b.t, 'power3.inOut'); const arc = Math.sin(Math.PI * p) * Math.hypot(b.x - a.x, b.y - a.y) * 0.06; x = a.x + (b.x - a.x) * p + arc * 0.4; y = a.y + (b.y - a.y) * p - arc; } }
  const o = show ? clamp((t - show[0]) / 0.3) * clamp((show[1] - t) / 0.3) : 1; if (o <= 0) return null;
  const clicks = path.filter(p => p.click && t >= p.t - 0.08 && t < p.t + 0.7);
  const press = clicks.length ? Math.max(...clicks.map(c => Math.exp(-Math.abs(t - c.t) * 14))) : 0;
  return <>
    {clicks.map((c, i) => { const p = clamp((t - c.t) / 0.6); return <div key={i} style={{position: 'absolute', left: c.x, top: c.y, width: size * 3.4 * p, height: size * 3.4 * p, marginLeft: -size * 1.7 * p, marginTop: -size * 1.7 * p, borderRadius: '50%', border: `${size * 0.07}px solid ${C.goldHi}`, opacity: (1 - p) * 0.9 * o, boxShadow: `0 0 ${size}px rgba(246,220,154,0.5)`}}/>; })}
    <svg width={size} height={size * 1.3} viewBox="0 0 20 26" style={{position: 'absolute', left: x, top: y, opacity: o, transform: `scale(${1 - press * 0.14})`, transformOrigin: '2px 2px', filter: `drop-shadow(0 ${size * 0.08}px ${size * 0.16}px rgba(0,0,0,0.65))`}}>
      <path d="M2 1.5 L2 20 L7 15.6 L10.4 23.6 L13.6 22.2 L10.2 14.4 L17 14.4 Z" fill="#fffaf0" stroke="#1a120c" strokeWidth="1.2" strokeLinejoin="round"/>
    </svg>
  </>;
};
