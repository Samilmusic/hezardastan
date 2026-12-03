import React, {useMemo} from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import {Nightingale, restPose} from '../three/Nightingale';
import {MorphCloud} from '../three/MorphCloud';
import {Backdrop, Cam, CamState, Dust, makeCam, project} from '../three/stage';
import {env, useAssets} from '../lib/assets';
import {C, FONT_TEXT} from '../lib/theme';
import {clamp, keys, lerp, mulberry, noise1, seg, tw} from '../lib/math';
import {Tagline} from '../ui/Tagline';

/**
 * Scene 6 — the interfaces' light gathers back into the nightingale, which flies into a golden sunrise;
 * the sun becomes the academy's emblem. Times are scene-local seconds.
 */
export type S6Timing = {form: number; bird: number; bloom: number; logo: number; word: number; tag: number; url: number; end: number};
export const S6_MAIN: S6Timing = {form: 0, bird: 2.0, bloom: 6.25, logo: 7.0, word: 9.0, tag: 9.7, url: 10.5, end: 13};
const SUN = new THREE.Vector3(0, 2.2, -80);

export const Scene6Finale: React.FC<{T?: S6Timing; audioAt?: number}> = ({T = S6_MAIN, audioAt = 77}) => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig(); const t = f / 60, aspect = width / height, vert = aspect < 1;
  const {analysis} = useAssets();
  const S = useMemo(() => {
    const bird = new Nightingale();
    const ref = new Nightingale(); ref.update({...restPose, spread: 1, flap: 0.3, legs: 0, tailFan: 0.6});
    const N = 70000, r = mulberry(21), B = ref.samplePoints(N, r), A = new Float32Array(N * 3), cA = new Float32Array(N * 3), cB = new Float32Array(N * 3);
    // source: the floating interface panels of the previous scene (rectangles of light in front of the camera)
    const rects = Array.from({length: 11}, (_, i) => ({c: new THREE.Vector3((r() - 0.5) * (vert ? 3.2 : 8), (r() - 0.5) * (vert ? 5 : 3.6), -3.5 - r() * 5), w: 1.2 + r() * 1.4, h: 0.75 + r() * 0.8, ry: (r() - 0.5) * 0.9}));
    for (let i = 0; i < N; i++) {
      const q = rects[i % rects.length], u = r() - 0.5, v = r() - 0.5, edge = r() < 0.3;
      const x = (edge ? Math.sign(u) * 0.5 : u) * q.w, y = (edge && r() < 0.5 ? Math.sign(v) * 0.5 : v) * q.h;
      A[i * 3] = q.c.x + Math.cos(q.ry) * x; A[i * 3 + 1] = q.c.y + y; A[i * 3 + 2] = q.c.z + Math.sin(q.ry) * x;
      const k = 0.3 + 0.7 * r(); cA[i * 3] = 0.95 * k; cA[i * 3 + 1] = 0.7 * k; cA[i * 3 + 2] = 0.38 * k; cB[i * 3] = 1.0 * k; cB[i * 3 + 1] = 0.66 * k; cB[i * 3 + 2] = 0.28 * k;
    }
    return {bird, cloud: new MorphCloud(A, B, cA, cB, 8)};
  }, [vert]);

  // camera: gliding behind the bird, rising gently with the sun
  const cam: CamState = {pos: [noise1(t * 0.3, 3) * 0.02, 0.1 + t * 0.012 + noise1(t * 0.27, 5) * 0.015, 0], look: [0, 0.32 + 0.12 * seg(t, T.bird, T.bloom), -10], fov: vert ? 46 : 30};
  const C3 = makeCam(cam, aspect), sunP = project(C3, SUN);

  // the bird: reborn, then away toward the light
  const fly = tw(t, T.bird - 0.6, T.bloom + 0.6, 'power2.in');
  const flapT = t * 3.4, flap = Math.sin(flapT * Math.PI * 2) * 0.85 + 0.1;
  const bpos = new THREE.Vector3(lerp(vert ? 0.05 : 0.42, 0, fly) + Math.sin(t * 0.9) * 0.05 * (1 - fly), lerp(-0.42, 2.0, fly * fly) + Math.sin(flapT * Math.PI * 2 + 1.2) * 0.02, lerp(-2.3, -42, fly));
  S.bird.update({...restPose, time: t, spread: 1, flap, legs: 0, tailFan: 0.55 + 0.2 * Math.sin(flapT * Math.PI * 2 + 0.5), wind: 1, headPitch: -0.05});
  S.bird.group.position.copy(bpos); S.bird.group.rotation.set(0, Math.PI / 2 + lerp(0.5, 0.0, tw(t, T.form, T.bird + 2.5, 'sine.inOut')), 0.1 + flap * 0.03, 'YXZ'); S.bird.group.updateMatrixWorld(true);
  const born = tw(t, T.bird - 0.9, T.bird + 0.5, 'sine.inOut');
  const bu = S.bird.material.uniforms;
  bu.uDissolve.value = 1 - born; bu.uGold.value = (1 - born) * 0.9 + 0.12; bu.uTrans.value = 1; bu.uKeyDir.value.copy(SUN.clone().sub(bpos).normalize());
  const dawn = tw(t, T.form + 0.5, T.bloom, 'sine.inOut');
  bu.uExposure.value = 0.9 + dawn * 0.5; bu.uRim.value = 3 + dawn * 2; S.bird.group.visible = born > 0.001 && t < T.logo;
  // light → bird
  const cu = S.cloud.mat.uniforms; cu.uMA.value.identity(); cu.uMB.value.copy(S.bird.group.matrixWorld);
  const mt = seg(t, T.form, T.bird + 0.35); cu.uT.value = mt; cu.uTime.value = t; cu.uH.value = height; cu.uSize.value = lerp(2.2, 1.0, mt); cu.uTurb.value = 0.8; cu.uStagger.value = 0.5; cu.uPush.value.set(0, 0.1, 0.3);
  cu.uAlpha.value = seg(t, T.form - 0.3, T.form + 0.5) * (1 - tw(t, T.bird + 0.2, T.bird + 1.5, 'sine.inOut')) * 0.9; S.cloud.points.visible = cu.uAlpha.value > 0.002;

  // sun bloom → emblem
  const bloom = tw(t, T.bloom - 0.5, T.logo, 'power2.in') * (1 - tw(t, T.logo, T.logo + 1.6, 'power2.out'));
  const logoIn = tw(t, T.logo - 0.05, T.logo + 1.1, 'power3.out'), out = 1 - tw(t, T.end - 0.75, T.end - 0.12, 'sine.inOut');
  const after = seg(t, T.logo - 0.1, T.logo + 0.4);
  const u = Math.min(width, height), L = vert ? u * 0.78 : u * 0.74, cx = width / 2, top = vert ? height * 0.22 : height * 0.035;
  const sig = analysis.events.filter(e => e.type.includes('sign') && e.t + 0 >= audioAt).map(e => e.t - audioAt);
  const pulse = sig.reduce((a, s) => Math.max(a, t >= s ? Math.exp(-(t - s) * 5) : 0), 0);
  const sheenX = tw(t, T.logo + 0.7, T.logo + 2.3, 'sine.inOut');
  const wordMask = (() => { const a = tw(t, T.word, T.word + 1.2, 'power2.out'), w = -30 + a * 160; return `linear-gradient(to left, #000 ${w - 30}%, transparent ${w}%)`; })();
  return <AbsoluteFill style={{background: '#000'}}>
    <ThreeCanvas width={width} height={height} linear flat gl={{antialias: true, alpha: false}} camera={{fov: cam.fov, position: cam.pos}}>
      <Cam s={cam}/>
      <Backdrop time={t + 40} aspect={aspect} glow={[sunP.x, sunP.y]} glowCol="#ffb04e" glowI={(0.25 + dawn * 1.15) * (1 - after * 0.93)} shafts={0.5 + dawn * 0.5} fog={(0.25 + dawn * 0.3) * (1 - after * 0.8)} fogCol="#3a2416" top={dawn > 0.5 ? '#0a0706' : '#040303'} bottom="#120a05" horizon={sunP.y + 0.035} horizonCol="#ff9b3d" horizonI={dawn * 0.7 * (1 - after)} ridges={1 - after}/>
      <Dust time={t + 20} h={height} focus={3} count={vert ? 900 : 1600} size={1.2} alpha={0.75} center={[0, 0.4, -3.2]} box={[9, 5, 7]} pulse={pulse}/>
      <primitive object={S.bird.group}/>
      <primitive object={S.cloud.points}/>
    </ThreeCanvas>
    <AbsoluteFill style={{background: `radial-gradient(circle at ${sunP.x * 100}% ${sunP.y * 100}%, rgba(255,236,190,${bloom}) 0%, rgba(255,190,96,${bloom * 0.9}) ${18 + bloom * 30}%, rgba(190,110,30,${bloom * 0.55}) ${45 + bloom * 40}%, rgba(0,0,0,0) 130%)`, mixBlendMode: 'screen'}}/>
    {/* end card */}
    <div style={{position: 'absolute', inset: 0, opacity: out}}>
      <AbsoluteFill style={{background: `radial-gradient(ellipse 60% 55% at 50% ${vert ? 42 : 40}%, rgba(216,165,69,${0.13 * logoIn + pulse * 0.05}), transparent 70%)`}}/>
      {/* emblem (upper part of the official logo) */}
      <div style={{position: 'absolute', left: cx - L / 2, top, width: L, height: L * 0.69, overflow: 'hidden', mixBlendMode: 'screen', opacity: logoIn, transform: `scale(${1.1 - 0.1 * logoIn + pulse * 0.006})`, transformOrigin: '50% 60%', filter: `blur(${(1 - logoIn) * L * 0.02}px) brightness(${1 + (1 - logoIn) * 1.5 + pulse * 0.25})`}}>
        <Img src={staticFile('brand/logo.jpg')} style={{width: L, height: L, display: 'block'}}/>
        <div style={{position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent ${sheenX * 140 - 30}%, rgba(255,240,200,0.55) ${sheenX * 140 - 15}%, transparent ${sheenX * 140}%)`, mixBlendMode: 'overlay'}}/>
      </div>
      {/* the official calligraphic wordmark «آوای هزاردستان», written in from right to left */}
      <div style={{position: 'absolute', left: cx - L / 2, top: top + L * 0.69, width: L, height: L * 0.2, overflow: 'hidden', mixBlendMode: 'screen', WebkitMaskImage: wordMask, maskImage: wordMask, filter: `brightness(${1 + pulse * 0.2})`}}>
        <Img src={staticFile('brand/logo.jpg')} style={{width: L, height: L, display: 'block', marginTop: -L * 0.69}}/>
      </div>
      <Tagline text="جایی که هنر با آینده ملاقات می‌کند" t={t} inAt={T.tag} outAt={T.end + 5} y={vert ? 0.665 : 0.885} size={vert ? 0.05 : 0.04} line={false} font="text" weight={300}/>
      <div style={{position: 'absolute', left: 0, right: 0, top: (vert ? 0.725 : 0.945) * height, textAlign: 'center', transform: 'translateY(-50%)', fontFamily: FONT_TEXT, fontWeight: 300, fontSize: (vert ? 0.032 : 0.026) * Math.min(width, height * 1.6), letterSpacing: '0.22em', color: C.goldHi, opacity: 1 * tw(t, T.url, T.url + 1.0, 'power2.out'), direction: 'ltr'}}>avayehezardastan.com</div>
    </div>
  </AbsoluteFill>;
};
