import React from 'react';
import {useVideoConfig} from 'remotion';
import {C, FONT_DISPLAY, FONT_TEXT} from '../lib/theme';
import {tw} from '../lib/math';

/**
 * Persian headline: revealed right-to-left (the reading direction) through a soft light wipe,
 * resolving from a slight blur, with a hairline that draws itself underneath.
 */
export const Tagline: React.FC<{text: string; t: number; inAt: number; outAt: number; x?: number; y: number; size?: number; sub?: string; align?: 'center' | 'right' | 'left'; line?: boolean; font?: 'display' | 'text'; weight?: number; dur?: number}> = ({text, t, inAt, outAt, x = 0.5, y, size = 0.058, sub, align = 'center', line = true, font = 'display', weight, dur = 1.3}) => {
  const {width, height} = useVideoConfig(); const u = Math.min(width, height * 1.6);
  if (t < inAt - 0.05 || t > outAt + 0.9) return null;
  const a = tw(t, inAt, inAt + dur, 'power2.out'), o = 1 - tw(t, outAt, outAt + 0.8, 'power2.in');
  const wipe = -30 + a * 160; // % position of the wipe edge, moving right→left
  const mask = `linear-gradient(to left, #000 ${wipe - 30}%, transparent ${wipe}%)`;
  const fs = size * u;
  const tx = align === 'center' ? '-50%' : align === 'right' ? '-100%' : '0%';
  return <div style={{position: 'absolute', left: x * width, top: y * height, transform: `translate(${tx}, -50%) translateY(${(1 - a) * fs * 0.18}px)`, opacity: o, direction: 'rtl', textAlign: align, whiteSpace: 'nowrap', filter: `blur(${(1 - a) * fs * 0.1 + (1 - o) * fs * 0.12}px)`}}>
    <div style={{fontFamily: font === 'display' ? FONT_DISPLAY : FONT_TEXT, fontWeight: weight ?? (font === 'display' ? 600 : 300), fontSize: fs, lineHeight: 1.7, padding: `0 ${fs * 0.3}px`, backgroundImage: `linear-gradient(180deg, ${C.goldHi} 8%, ${C.gold} 52%, ${C.goldDeep} 96%)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitMaskImage: mask, maskImage: mask, textShadow: 'none'}}>{text}</div>
    {line && <div style={{height: Math.max(1, fs * 0.022), width: `${tw(t, inAt + 0.25, inAt + dur + 0.5, 'power3.inOut') * 56}%`, margin: align === 'center' ? `${fs * 0.08}px auto 0` : `${fs * 0.08}px 0 0`, background: `linear-gradient(90deg, transparent, ${C.gold}, transparent)`, opacity: 0.8}}/>}
    {sub && <div style={{fontFamily: FONT_TEXT, fontWeight: 300, fontSize: fs * 0.36, color: C.cream, opacity: 0.72 * tw(t, inAt + 0.6, inAt + dur + 0.6, 'power2.out'), marginTop: fs * 0.22, letterSpacing: 0}}>{sub}</div>}
  </div>;
};
