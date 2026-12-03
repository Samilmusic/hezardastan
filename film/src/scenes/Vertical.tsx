import React, {useMemo} from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {Backdrop, CamState, Dust} from '../three/stage';
import {MorphCloud} from '../three/MorphCloud';
import {Stage3D} from '../ui/Stage3D';
import {Obj3D} from '../ui/World3D';
import {Display, Phone, Shot, ShotSeq, phoneH} from '../ui/Panels';
import {Tagline} from '../ui/Tagline';
import {C, FONT_DISPLAY, FONT_TEXT} from '../lib/theme';
import {env, useAssets} from '../lib/assets';
import {mulberry, noise1, seg, tw} from '../lib/math';
import {INSTRUMENTS, Wipe} from './Scene3Instruments';
import {ROLES} from './Scene5Ecosystem';
import {SH} from '../lib/shots';

/**
 * Vertical (9:16) scenes for the Reel and the Story. These are recomposed for a phone held upright —
 * the hero is always a phone-sized interface or a single tall subject — not crops of the 16:9 film.
 * All times are scene-local seconds; `at` is the scene's position in the audio for sound reactivity.
 */
const useT = () => { const f = useCurrentFrame(); const v = useVideoConfig(); return {t: f / 60, ...v, aspect: v.width / v.height}; };
const Atmos: React.FC<{t: number; at: number; glow?: [number, number]; glowI?: number; count?: number}> = ({t, at, glow = [0.5, 0.3], glowI = 0.3, count = 1100}) => {
  const {height, aspect} = useT(); const {analysis} = useAssets(); const rms = env(analysis.rms, t + at);
  return <>
    <Backdrop time={t + at} aspect={aspect} glow={glow} glowCol="#cf943f" glowI={glowI + rms * 0.1} shafts={0.4} fog={0.3} fogCol="#1e150e" top="#020201" bottom="#080504"/>
    <Dust time={t + at} h={height} focus={7} count={count} size={1.3} alpha={0.85} center={[0, 0.3, 3]} box={[7, 11, 9]} pulse={rms}/>
  </>;
};
const camV = (t: number, z = 9, y = 0): CamState => ({pos: [noise1(t * 0.3, 1) * 0.03, y + noise1(t * 0.26, 2) * 0.03, z], look: [0, y, 0], fov: 34});

/** The website in the hand: one phone, real mobile pages, taps on the beat. */
export const VSite: React.FC<{at: number; dur: number; taps: number[]; ids: string[]; tagline?: string; tagAt?: number}> = ({at, dur, taps, ids, tagline, tagAt = 0.4}) => {
  const {t} = useT(); const pw = 640, ph = phoneH(pw);
  const inn = tw(t, 0, 1.1, 'power3.out'), out = tw(t, dur - 0.35, dur, 'power2.in');
  const cam = camV(t, 8.6 - seg(t, 0, dur) * 0.7, 0.25);
  return <Stage3D cam={cam} gl={<Atmos t={t} at={at} glow={[0.5, 0.45]}/>} over={tagline ? <Tagline text={tagline} t={t} inAt={tagAt} outAt={dur - 0.9} y={0.115} size={0.062}/> : null}>
    <Obj3D pos={[0, -0.1 - (1 - inn) * 2.2, 0]} rot={[0.03, -0.5 * (1 - inn) + Math.sin(t * 0.7) * 0.05, 0]} w={pw} h={ph} worldW={2.1} opacity={seg(t, 0, 0.3) * (1 - out)}>
      <Phone w={pw} sheen={0.1 + t * 0.12} glow={1.4}>{(sw, sh) => <>
        <ShotSeq ids={ids} at={[0, ...taps]} t={t} w={sw} h={sh} scroll={0}/>
        {taps.map((tp, i) => { const p = seg(t, tp - 0.05, tp + 0.55); return p > 0 && p < 1 ? <div key={i} style={{position: 'absolute', left: sw * (0.5 + (i % 2 ? 0.2 : -0.18)), top: sh * (0.62 - i * 0.2), width: sw * 0.34 * p, height: sw * 0.34 * p, marginLeft: -sw * 0.17 * p, marginTop: -sw * 0.17 * p, borderRadius: '50%', border: `${sw * 0.008}px solid ${C.goldHi}`, background: `rgba(246,220,154,${0.18 * (1 - p)})`, opacity: 1 - p}}/> : null; })}
      </>}</Phone>
    </Obj3D>
  </Stage3D>;
};

/** Instruments, one per phrase of the score. */
export const VInstruments: React.FC<{at: number; dur: number; slots: {slug: string; t: number}[]; tagline?: string}> = ({at, dur, slots, tagline}) => {
  const {t, width, height} = useT(); const cam = camV(t);
  return <Stage3D cam={cam} gl={<Atmos t={t} at={at} glow={[0.5, 0.4]} glowI={0.36}/>} over={<>
    {slots.map((s, i) => {
      const ins = INSTRUMENTS.find(x => x.slug === s.slug)!, a = s.t, b = i < slots.length - 1 ? slots[i + 1].t : dur; if (t < a - 0.1 || t > b + 0.1) return null;
      const inn = tw(t, a, a + 0.6, 'power3.out'), out = seg(t, b - 0.02, b), life = (t - a) / (b - a);
      const iw = ins.ar > 1.5 ? width * 0.86 : Math.min(width * 0.8, height * 0.5 * ins.ar), ih = iw / ins.ar;
      return <AbsoluteFill key={s.slug} style={{opacity: 1 - out}}>
        <div style={{position: 'absolute', left: width / 2 - iw / 2, top: height * 0.4 - ih / 2, width: iw, height: ih, opacity: inn, transform: `translateY(${(1 - inn) * 60 - life * 20}px) rotate(${ins.rot * 0.6 + life * 1.5}deg) scale(${0.93 + inn * 0.07 + life * 0.04})`, filter: `drop-shadow(0 30px 50px rgba(0,0,0,0.8)) drop-shadow(0 0 60px rgba(216,165,69,0.28)) blur(${(1 - inn) * 14}px)`}}><Img src={staticFile(`instruments/${ins.slug}.webp`)} style={{width: '100%', height: '100%'}}/></div>
        <div style={{position: 'absolute', left: 0, right: 0, top: height * 0.69, textAlign: 'center', direction: 'rtl'}}>
          <div style={{fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: width * 0.2, lineHeight: 1.3, backgroundImage: `linear-gradient(180deg, ${C.goldHi}, ${C.gold} 55%, ${C.goldDeep})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', opacity: inn, transform: `translateY(${(1 - inn) * 40}px)`}}>{ins.name}</div>
          <div style={{fontFamily: FONT_TEXT, fontWeight: 300, fontSize: width * 0.04, color: C.cream, opacity: 0.75 * tw(t, a + 0.15, a + 0.7)}}>سازهای {ins.family}</div>
        </div>
      </AbsoluteFill>;
    })}
    {slots.map((s, i) => i > 0 && <Wipe key={i} kind={INSTRUMENTS.find(x => x.slug === s.slug)!.wipe} p={seg(t, s.t - 0.3, s.t + 0.3)} w={width} h={height}/>)}
    {tagline && <Tagline text={tagline} t={t} inAt={0.3} outAt={dur - 0.8} y={0.1} size={0.056}/>}
  </>}/>;
};

/** HezarAva: a ring of living light above a real conversation. */
export const VChat: React.FC<{at: number; dur: number; steps: number[]; ids: string[]; tagline?: string; tagAt?: number}> = ({at, dur, steps, ids, tagline, tagAt = 0.5}) => {
  const {t, height} = useT(); const {analysis} = useAssets(); const rms = env(analysis.rms, t + at), hi = env(analysis.high, t + at);
  const blip = steps.reduce((a, s) => Math.max(a, t >= s ? Math.exp(-(t - s) * 4.5) : 0), 0);
  const cloud = useMemo(() => { const N = 26000, r = mulberry(77), A = new Float32Array(N * 3), B = new Float32Array(N * 3), cA = new Float32Array(N * 3), cB = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const a = r() * 6.283, ring = r() < 0.72, rad = ring ? 1 + (r() - 0.5) * 0.05 * (1 + 3 * r() * r()) : Math.pow(r(), 0.6) * 0.92; B[i * 3] = Math.cos(a) * rad; B[i * 3 + 1] = Math.sin(a) * rad; B[i * 3 + 2] = (r() - 0.5) * 0.06; A[i * 3] = (r() - 0.5) * 9 - 6; A[i * 3 + 1] = (r() - 0.5) * 6 + 3; A[i * 3 + 2] = (r() - 0.5) * 6 - 2; const k = 0.35 + 0.65 * r(), g = ring ? 1 : 0.28; cA[i * 3] = k; cA[i * 3 + 1] = 0.68 * k; cA[i * 3 + 2] = 0.3 * k; cB[i * 3] = g * k; cB[i * 3 + 1] = 0.74 * g * k; cB[i * 3 + 2] = 0.36 * g * k; }
    return new MorphCloud(A, B, cA, cB, 5); }, []);
  const cu = cloud.mat.uniforms, hs = 0.36 * (1 + blip * 0.14 + rms * 0.06);
  cu.uMA.value.identity(); cu.uMB.value.compose(new THREE.Vector3(0, 2.25, 0.2), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, t * 0.25)), new THREE.Vector3(hs, hs, hs));
  cu.uT.value = seg(t, 0, 1.0); cu.uTime.value = t; cu.uH.value = height; cu.uTurb.value = 0.5; cu.uStagger.value = 0.4; cu.uSize.value = 1.6 + blip * 1.2 + hi * 0.8; cu.uAlpha.value = seg(t, 0, 0.3) * (0.6 + 0.4 * blip + 0.2 * rms) * (1 - seg(t, dur - 0.4, dur)); cu.uSpark.value = 0.5 + blip;
  const pw = 640, ph = phoneH(pw), inn = tw(t, 0.1, 1.0, 'power3.out'), out = tw(t, dur - 0.35, dur, 'power2.in');
  return <Stage3D cam={camV(t, 9.2 - seg(t, 0, dur) * 0.5, 0.3)} gl={<Atmos t={t} at={at} glow={[0.5, 0.13]} glowI={0.3 + blip * 0.15}/>} glOver={<primitive object={cloud.points}/>}
    over={tagline ? <Tagline text={tagline} t={t} inAt={tagAt} outAt={dur - 0.8} y={0.94} size={0.045}/> : null}>
    <Obj3D pos={[0, -0.55 - (1 - inn) * 1.5, 0]} rot={[0.02, Math.sin(t * 0.6) * 0.04, 0]} w={pw} h={ph} worldW={1.78} opacity={seg(t, 0.1, 0.5) * (1 - out)}>
      <Phone w={pw} sheen={0.1 + t * 0.1} glow={1.2 + blip}>{(sw, sh) => <ShotSeq ids={ids} at={[0, ...steps.slice(1)]} t={t} w={sw} h={sh}/>}</Phone>
    </Obj3D>
  </Stage3D>;
};

/** The ecosystem as a rising column of portals. */
export const VEco: React.FC<{at: number; dur: number; hits: number[]; tagline?: string}> = ({at, dur, hits, tagline}) => {
  const {t} = useT(); const W = 1920, H = 1080;
  const cam: CamState = {pos: [noise1(t * 0.3, 1) * 0.04, 0.1, 14.2 - seg(t, 0, dur) * 0.8], look: [0, 0.1, 0], fov: 34};
  const out = tw(t, dur - 0.4, dur, 'power2.in');
  return <Stage3D cam={cam} gl={<Atmos t={t} at={at} glow={[0.5, 0.5]} glowI={0.3} count={1400}/>} over={tagline ? <Tagline text={tagline} t={t} inAt={0.3} outAt={dur - 0.8} y={0.075} size={0.05}/> : null}>
    {ROLES.map((r, i) => { const a = i < 2 ? hits[0] + i * 0.25 : (hits[1] ?? hits[0] + 1) + (i - 2) * 0.25, e = tw(t, a, a + 0.9, 'power3.out'), y = 2.25 - i * 1.72, sgn = i % 2 ? 1 : -1;
      return <React.Fragment key={r.key}>
        <Obj3D pos={[sgn * 0.12 + (1 - e) * sgn * 3, y, i * 0.15]} rot={[0, sgn * (0.16 + (1 - e) * 0.7), 0]} w={W + 30} h={H + 30} worldW={2.62} opacity={seg(t, a, a + 0.35) * (1 - out)}>
          <Display w={W + 30} h={H + 30} sheen={0.2 + t * 0.12 + i * 0.2}><Shot id={SH.eco[r.key][0]} w={W} h={H}/></Display>
        </Obj3D>
        <Obj3D pos={[0, y - 0.86, i * 0.15 + 0.2]} w={1400} h={170} worldW={2.3} opacity={tw(t, a + 0.3, a + 1.0) * (1 - out)}>
          <div style={{direction: 'rtl', textAlign: 'center', whiteSpace: 'nowrap'}}><span style={{fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 96, color: C.goldHi, textShadow: '0 4px 30px #000'}}>{r.name}</span></div>
        </Obj3D>
      </React.Fragment>; })}
  </Stage3D>;
};
