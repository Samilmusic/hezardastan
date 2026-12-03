import React, {useMemo} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {Backdrop, CamState, Dust} from '../three/stage';
import {Nightingale, restPose} from '../three/Nightingale';
import {MorphCloud} from '../three/MorphCloud';
import {Stage3D} from '../ui/Stage3D';
import {Obj3D} from '../ui/World3D';
import {Display, Phone, ShotSeq, phoneH} from '../ui/Panels';
import {Tagline} from '../ui/Tagline';
import {SH} from '../lib/shots';
import {C, FONT_DISPLAY, FONT_TEXT} from '../lib/theme';
import {env, useAssets} from '../lib/assets';
import {lerp, mulberry, noise1, seg, tw, vkeys} from '../lib/math';

/**
 * Scene 4 — the nightingale returns, and its light becomes HezarAva, the academy's assistant.
 * Every conversation on screen is a capture of the real assistant answering from demo data.
 * Local 0 = film 40.0 s. Message beats: 43.0, 45.5, 48.0, 50.5, 53.0, 55.0.
 */
const LIGHT = new THREE.Vector3(4, 3.5, -7);
export const Scene4HezarAva: React.FC = () => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig(); const t = f / 60, aspect = width / height;
  const {analysis} = useAssets(); const rms = env(analysis.rms, t + 40), hi = env(analysis.high, t + 40);
  const blips = analysis.events.filter(e => e.type === 'blip' && e.t >= 40 && e.t < 57.5).map(e => e.t - 40);
  const blip = blips.reduce((a, s) => Math.max(a, t >= s ? Math.exp(-(t - s) * 4.5) : 0), 0);

  const S = useMemo(() => {
    const bird = new Nightingale(); const ref = new Nightingale(); ref.update({...restPose, spread: 1, flap: 0.2, legs: 0, tailFan: 0.6});
    const N = 42000, r = mulberry(31), A = ref.samplePoints(N, r), B = new Float32Array(N * 3), cA = new Float32Array(N * 3), cB = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      // HezarAva's presence: a breathing ring of light with a soft inner corona
      const a = r() * Math.PI * 2, ring = r() < 0.72, rad = ring ? 1 + (r() - 0.5) * 0.05 * (1 + 3 * r() * r()) : Math.pow(r(), 0.6) * 0.92;
      B[i * 3] = Math.cos(a) * rad; B[i * 3 + 1] = Math.sin(a) * rad; B[i * 3 + 2] = (r() - 0.5) * 0.06;
      const k = 0.35 + 0.65 * r(); cA[i * 3] = k; cA[i * 3 + 1] = 0.68 * k; cA[i * 3 + 2] = 0.3 * k; const g = ring ? 1 : 0.28; cB[i * 3] = g * k; cB[i * 3 + 1] = 0.74 * g * k; cB[i * 3 + 2] = 0.36 * g * k;
    }
    return {bird, cloud: new MorphCloud(A, B, cA, cB, 12)};
  }, []);

  // ---- camera: wide → the guide on a phone → the student's portal → the whole family of roles
  const p = vkeys(t, [[0, [0.4, 0.5, 9.5]], [2.6, [0.3, 0.05, 4.9], 'power2.inOut'], [7.4, [0.05, 0.0, 4.5], 'sine.inOut'], [8.3, [3.2, 0.02, 5.6], 'power3.inOut'], [12.4, [3.5, 0.0, 5.2], 'sine.inOut'], [13.4, [1.65, 0.25, 12.6], 'power3.inOut'], [17.6, [1.65, 0.2, 11.8], 'sine.out']]);
  const l = vkeys(t, [[0, [0, 0.4, 0]], [2.6, [0, 0.12, 0], 'power2.inOut'], [7.4, [0, 0.1, 0]], [8.3, [3.3, 0.12, 0], 'power3.inOut'], [12.4, [3.3, 0.1, 0]], [13.4, [1.65, 0.2, 0], 'power3.inOut']]);
  const cam: CamState = {pos: [p[0] + noise1(t * 0.3, 1) * 0.02, p[1] + noise1(t * 0.26, 2) * 0.015, p[2]], look: [l[0], l[1], l[2]], fov: 30};

  // ---- bird flight in, then light
  const fp = tw(t, 0, 2.35, 'power2.out');
  const path = new THREE.Vector3(lerp(-7.5, 0, fp), lerp(2.6, 1.42, fp) + Math.sin(fp * Math.PI) * 0.5, lerp(-5, 0.15, fp));
  const flapT = t * 4.6, flap = Math.sin(flapT * Math.PI * 2) * 0.9 + 0.1;
  S.bird.update({...restPose, time: t, spread: 1, flap, legs: 0, tailFan: 0.6, wind: 1});
  const d = new THREE.Vector3(7.5, -1.2 + Math.cos(fp * Math.PI) * 0.6, 5.15).normalize();
  S.bird.group.position.copy(path); S.bird.group.rotation.set(0, Math.atan2(-d.z, d.x), Math.asin(d.y) + 0.1, 'YXZ'); S.bird.group.updateMatrixWorld(true);
  const dis = seg(t, 1.75, 2.4), bu = S.bird.material.uniforms;
  bu.uDissolve.value = dis; bu.uGold.value = 0.25 + dis * 0.7; bu.uTrans.value = 1; bu.uKeyDir.value.copy(LIGHT.clone().sub(path).normalize()); bu.uRim.value = 4; bu.uExposure.value = 1.15 * seg(t, 0, 0.5);
  S.bird.group.visible = dis < 0.999;
  const halo = vkeys(t, [[0, [0, 1.42, 0.15, 0.2]], [7.4, [0, 1.42, 0.15, 0.2]], [8.3, [3.3, 1.28, 0.2, 0.2], 'power3.inOut'], [12.4, [3.3, 1.28, 0.2, 0.2]], [13.4, [1.65, 2.05, 0.4, 0.36], 'power3.inOut']]);
  const cu = S.cloud.mat.uniforms, hs = halo[3] * (1 + blip * 0.14 + rms * 0.06);
  cu.uMA.value.copy(S.bird.group.matrixWorld);
  cu.uMB.value.compose(new THREE.Vector3(halo[0], halo[1], halo[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, t * 0.25)), new THREE.Vector3(hs, hs, hs));
  cu.uT.value = seg(t, 1.7, 3.1); cu.uTime.value = t; cu.uH.value = height; cu.uTurb.value = 0.5; cu.uStagger.value = 0.4; cu.uSize.value = 1.5 + blip * 1.2 + hi * 0.8; cu.uAlpha.value = seg(t, 1.6, 2.0) * (0.55 + 0.45 * blip + 0.2 * rms) * (1 - seg(t, 17.0, 17.6)); cu.uSpark.value = 0.5 + blip;

  const pw = 640, ph = phoneH(pw), dw = 2560, dh = 1440;
  const panel = (inAt: number) => tw(t, inAt, inAt + 0.9, 'power3.out');
  const lab = (text: string, sub: string, x: number, y: number, a: number) => <Obj3D pos={[x, y, 0.05]} w={1400} h={220} worldW={2.2} opacity={a}>
    <div style={{direction: 'rtl', textAlign: 'center', width: '100%'}}><span style={{fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 84, color: C.goldHi}}>{text}</span><span style={{fontFamily: FONT_TEXT, fontWeight: 300, fontSize: 46, color: C.cream, opacity: 0.7, marginRight: 34}}>{sub}</span></div>
  </Obj3D>;
  const wide = seg(t, 12.6, 13.6);
  return <Stage3D cam={cam}
    gl={<>
      <Backdrop time={t + 40} aspect={aspect} glow={[0.5, 0.2]} glowCol="#d9a04a" glowI={0.26 + blip * 0.16 + rms * 0.1} shafts={0.5 + blip * 0.3} fog={0.32} fogCol="#1d1510" top="#020202" bottom="#070504"/>
      <Dust time={t + 40} h={height} focus={5} count={1700} size={1.2 + hi * 0.5} alpha={0.85} center={[1.5, 0.4, 2]} box={[16, 6, 10]} pulse={rms + blip}/>
      <primitive object={S.bird.group}/>
    </>}
    glOver={<><primitive object={S.cloud.points}/></>}
    over={<Tagline text="هزارآوا؛ همراه هوشمند شما در مسیر موسیقی" t={t} inAt={13.7} outAt={16.4} y={0.905} size={0.042}/>}>
    {/* visitor: «کشف ساز» guide on a phone */}
    <Obj3D pos={[0, -0.22 - (1 - panel(2.3)) * 0.4, 0]} rot={[0, -0.06 + wide * 0.02, 0]} w={pw} h={ph} worldW={1.08} opacity={seg(t, 2.3, 2.9)}>
      <Phone w={pw} sheen={0.2 + t * 0.04} glow={1 + blip}>{(sw, sh) => <ShotSeq ids={SH.guide} at={[0, 3.0, 5.5, 7.0]} t={t} w={sw} h={sh}/>}</Phone>
    </Obj3D>
    {/* student: next class + tuition from the portal assistant */}
    <Obj3D pos={[3.3, -0.2 - (1 - panel(7.5)) * 0.3, 0]} rot={[0, -0.05 - wide * 0.12, 0]} w={dw + 40} h={dh + 40} worldW={2.75} opacity={seg(t, 7.5, 8.2)}>
      <Display w={dw + 40} h={dh + 40} bezel={20} sheen={0.2 + t * 0.04} glow={1 + blip}><ShotSeq ids={SH.studentChat} at={[0, 10.5]} t={t} w={dw} h={dh}/></Display>
    </Obj3D>
    {/* teacher + management */}
    <Obj3D pos={[-3.3, -0.2 - (1 - panel(13.0)) * 0.4, 0.3]} rot={[0, 0.22, 0]} w={dw + 40} h={dh + 40} worldW={2.75} opacity={seg(t, 13.0, 13.5)}>
      <Display w={dw + 40} h={dh + 40} bezel={20} sheen={0.3 + t * 0.03} glow={1}><ShotSeq ids={SH.teacherChat} at={[0]} t={t} w={dw} h={dh}/></Display>
    </Obj3D>
    <Obj3D pos={[6.6, -0.2 - (1 - panel(15.0)) * 0.4, 0.3]} rot={[0, -0.3, 0]} w={dw + 40} h={dh + 40} worldW={2.75} opacity={seg(t, 15.0, 15.5)}>
      <Display w={dw + 40} h={dh + 40} bezel={20} sheen={0.4 + t * 0.03} glow={1}><ShotSeq ids={SH.adminChat} at={[0]} t={t} w={dw} h={dh}/></Display>
    </Obj3D>
    {lab('بازدیدکننده', 'کشف ساز', 0, -1.52, wide)}
    {lab('هنرجو', 'کلاس و شهریه', 3.3, -1.22, wide)}
    {lab('استاد', 'برنامه و سهم جلسات', -3.3, -1.22, wide * panel(13.0))}
    {lab('مدیریت', 'گزارش و درخواست‌ها', 6.6, -1.22, wide * panel(15.0))}
  </Stage3D>;
};
