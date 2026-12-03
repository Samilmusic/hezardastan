import React, {useMemo} from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import {Nightingale, restPose, BirdPose} from '../three/Nightingale';
import {Branch} from '../three/Branch';
import {SongWaves} from '../three/SongWaves';
import {MorphCloud, screenPlane} from '../three/MorphCloud';
import {Backdrop, Cam, CamState, Dust, makeCam, project} from '../three/stage';
import {env, useAssets} from '../lib/assets';
import {clamp, keys, lerp, mulberry, noise1, seg, smooth, tw} from '../lib/math';
import {Tagline} from '../ui/Tagline';

/**
 * Scene 1 — «تولد هزارآوا». Darkness → the nightingale on its branch → song made visible →
 * flight into the lens → feathers become the particles that write the academy's logo.
 * `T` remaps the scene for the shorter vertical cuts: times below are in main-film seconds.
 */
export type S1Timing = {reveal: number; sing0: number; sing1: number; wings: number; fly: number; dissolve: number; lock: number; out: number; revealDur?: number};
export const S1_MAIN: S1Timing = {reveal: 2.6, sing0: 5.9, sing1: 8.75, wings: 9.0, fly: 9.4, dissolve: 9.95, lock: 11.0, out: 12.0};

const LIGHT = new THREE.Vector3(-2.6, 1.15, -9);
const PERCH = new THREE.Vector3(0, -0.085, 0);

export const Scene1Birth: React.FC<{T?: S1Timing; tagline?: boolean; songOffset?: number; forceSong?: number}> = ({T = S1_MAIN, tagline = true, songOffset = 0, forceSong}) => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig(); const t = f / 60, aspect = width / height, vert = aspect < 1;
  const {analysis, logoPoints} = useAssets();
  const song = (x: number) => { if (forceSong !== undefined) return forceSong * (0.75 + 0.25 * Math.sin(x * 40)); const v = env(analysis.bird, x + songOffset); return analysis.bird.length ? clamp(v * 1.5) : fallbackSong(x, T); };

  const S = useMemo(() => {
    const bird = new Nightingale(), branch = new Branch(), waves = new SongWaves();
    // particle source: the bird in a flight pose
    const ref = new Nightingale(); ref.update({...restPose, spread: 1, flap: 0.25, legs: 0, tailFan: 0.7});
    const N = logoPoints.length / 6, r = mulberry(5), A = ref.samplePoints(N, r), B = new Float32Array(N * 3), cA = new Float32Array(N * 3), cB = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      B[i * 3] = logoPoints[i * 6]; B[i * 3 + 1] = logoPoints[i * 6 + 1]; B[i * 3 + 2] = (r() - 0.5) * 0.004;
      const l = logoPoints[i * 6 + 2], k = 0.35 + 0.65 * r();
      cA[i * 3] = 1.0 * k; cA[i * 3 + 1] = 0.66 * k; cA[i * 3 + 2] = 0.3 * k;
      cB[i * 3] = logoPoints[i * 6 + 3] * (0.5 + l); cB[i * 3 + 1] = logoPoints[i * 6 + 4] * (0.5 + l); cB[i * 3 + 2] = logoPoints[i * 6 + 5] * (0.5 + l);
    }
    const cloud = new MorphCloud(A, B, cA, cB, 3);
    return {bird, branch, waves, cloud};
  }, [logoPoints]);

  // ------------------------------------------------------------ camera
  const az = keys(t, [[0, -0.62], [T.sing0, 0.18], [T.wings, 0.5], [T.lock, 0.56]], 'sine.inOut');
  const R = keys(t, [[0, vert ? 6.4 : 5.6], [T.sing0, vert ? 4.6 : 3.7], [T.wings, vert ? 4.3 : 3.3], [T.lock + 1, vert ? 4.4 : 3.4]], 'sine.inOut');
  const ch = keys(t, [[0, 0.5], [T.sing0, 0.2], [T.wings, 0.12]], 'sine.inOut');
  const breath = [noise1(t * 0.35, 1) * 0.012, noise1(t * 0.31, 2) * 0.01]; // hand-held life
  const cam: CamState = {pos: [Math.sin(az) * R + breath[0], ch + breath[1], Math.cos(az) * R], look: [vert ? 0.2 : 0.62, vert ? 0.3 : 0.16, 0], fov: vert ? 30 : 22};
  const C3 = makeCam(cam, aspect);

  // ------------------------------------------------------------ bird performance
  const s = song(t), sSm = (song(t - 0.03) + s + song(t + 0.03)) / 3;
  const singing = seg(t, T.sing0 - 0.4, T.sing0) * (1 - seg(t, T.sing1, T.sing1 + 0.25));
  const glance = (a: number, to: number) => tw(t, a, a + 0.14, 'power3.out') * to; // birds move their heads in quick saccades
  const g0 = T.reveal + 0.9, span = Math.max(0.5, T.sing0 - g0);
  const headYaw = glance(g0, 0.5) + glance(g0 + span * 0.33, -0.85) + glance(g0 + span * 0.62, 0.55) + glance(T.sing0 - 0.5, -0.32) + glance(T.sing1 + 0.05, 0.45) * (1 - seg(t, T.wings, T.wings + 0.2));
  const fl = seg(t, T.wings, T.wings + 0.34), flying = seg(t, T.fly, T.fly + 0.2);
  const flapT = Math.max(0, t - T.wings), flap = fl * (Math.sin(flapT * Math.PI * 2 * 5.2 - 0.6) * 0.95 + 0.12);
  const pose: BirdPose = {
    ...restPose, time: t,
    sing: singing * clamp(0.18 + s * 1.3), throat: singing * (0.35 + 0.65 * sSm),
    headYaw: headYaw * (1 - fl), headPitch: singing * (0.34 + 0.1 * sSm) + glance(g0 + span * 0.33, 0.12) - fl * 0.1,
    tailFan: singing * 0.12 * sSm + fl * 0.8, tailLift: singing * 0.1 + noise1(t * 1.3, 4) * 0.03 - fl * 0.05,
    spread: tw(t, T.wings, T.wings + 0.3, 'power2.out'), flap, legs: 1 - seg(t, T.fly, T.fly + 0.25), wind: 0.5 + fl,
  };
  S.bird.update(pose);
  // flight path: off the branch, straight at the lens, passing just over it
  const fp = tw(t, T.fly, T.lock - 0.05, 'power1.in');
  const camV = new THREE.Vector3(...cam.pos), rightV = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
  const end = camV.clone().multiplyScalar(0.72).addScaledVector(rightV, vert ? 0.25 : 1.15).add(new THREE.Vector3(0, 0.75, 0));
  const crouch = -0.035 * Math.sin(Math.PI * seg(t, T.wings, T.fly)) + 0.06 * smooth(seg(t, T.fly - 0.1, T.fly + 0.2));
  const bpos = PERCH.clone().lerp(end, fp); bpos.y += crouch + Math.sin(Math.PI * fp) * 0.16 + flying * Math.sin(flapT * Math.PI * 2 * 5.2 + 0.9) * 0.012;
  const to = end.clone().sub(PERCH), yawFly = Math.atan2(-to.z, to.x);
  const turn = tw(t, T.wings - 0.05, T.fly + 0.25, 'power2.inOut');
  S.bird.group.position.copy(bpos);
  S.bird.group.rotation.set(0, yawFly * turn, lerp(0.2, 0.12 + Math.atan2(to.y, Math.hypot(to.x, to.z)), turn), 'YXZ');
  S.bird.group.updateMatrixWorld(true);

  // ------------------------------------------------------------ light
  const reveal = tw(t, T.reveal, T.reveal + (T.revealDur ?? 3.2), 'sine.inOut');
  const keyDir = LIGHT.clone().sub(bpos).normalize();
  const dis = seg(t, T.dissolve, T.dissolve + 0.62);
  for (const m of [S.bird.material, S.branch.mat]) { m.uniforms.uKeyDir.value.copy(keyDir); m.uniforms.uExposure.value = reveal * (m === S.bird.material ? 1 + dis * 0.3 : 1 - seg(t, T.dissolve, T.lock - 0.2)); }
  S.bird.material.uniforms.uRim.value = 2.4 + 1.2 * reveal + sSm * singing * 1.2;
  S.bird.material.uniforms.uDissolve.value = dis;
  S.bird.material.uniforms.uGold.value = dis * 0.8; S.bird.material.uniforms.uTrans.value = pose.spread;
  S.bird.group.visible = dis < 0.999;
  S.branch.mat.uniforms.uT.value = t;
  const glowP = project(C3, LIGHT);

  // ------------------------------------------------------------ voice
  const beakL = new THREE.Vector3(0.7, 0.3, 0), beak = beakL.clone().applyMatrix4(S.bird.group.matrixWorld);
  const vdir = (vert ? new THREE.Vector3(0.55, 0.8, 0.25) : new THREE.Vector3(0.93, 0.22, 0.3)).normalize();
  const wavesOn = seg(t, T.sing0 - 0.2, T.sing0 + 0.2) * (1 - seg(t, T.wings + 0.2, T.fly + 0.5));
  S.waves.update(t, x => (x > T.sing0 - 0.1 && x < T.sing1 + 0.2 ? song(x) : 0), beak, vdir, camV, vert ? 2.2 : 3.0, 1.35);
  S.waves.rmat.uniforms.uAlpha.value = wavesOn * 0.9; S.waves.smat.uniforms.uAlpha.value = wavesOn; S.waves.smat.uniforms.uH.value = height;
  S.waves.group.visible = wavesOn > 0.001;

  // ------------------------------------------------------------ feathers → logo
  const logoH = vert ? 0.42 : 0.66, logoY = vert ? 0.42 : 0.455, logoPx = logoH * height;
  const cu = S.cloud.mat.uniforms;
  const thru = tw(t, T.out, T.out + 0.85, 'power2.in'); // fly through the logo into the next world
  cu.uMA.value.copy(S.bird.group.matrixWorld); cu.uMB.value.copy(screenPlane(C3, 0.5, lerp(logoY, 0.5, thru), logoH * (1 + thru * 9), 3 - thru * 2.6));
  const mt = seg(t, T.dissolve + 0.02, T.lock + 0.12);
  cu.uT.value = mt; cu.uTime.value = t; cu.uH.value = height; cu.uSize.value = lerp(2.1, 0.95, mt); cu.uTurb.value = 1.15; cu.uPush.value.set(0, 0.25, 0.4);
  const lockFade = tw(t, T.lock, T.lock + 0.7, 'sine.inOut');
  cu.uAlpha.value = seg(t, T.dissolve, T.dissolve + 0.25) * lerp(1.0, 0.3, lockFade) * (1 + 1.2 * Math.sin(Math.PI * mt)) * (1 + thru * 2.5) * (1 - seg(t, T.out + 0.55, T.out + 0.85));
  cu.uSpark.value = lockFade; S.cloud.points.visible = t > T.dissolve - 0.02 && t < T.out + 0.86;

  const fadeOut = 1 - tw(t, T.out, T.out + 0.45, 'power2.in');
  const flash = Math.exp(-Math.max(0, t - T.lock) * 5) * seg(t, T.lock - 0.08, T.lock);
  return <AbsoluteFill style={{background: '#000', opacity: 1 - seg(t, T.out + 0.3, T.out + 0.85)}}>
    <ThreeCanvas width={width} height={height} linear flat gl={{antialias: true, alpha: false}} camera={{fov: cam.fov, position: cam.pos}}>
      <Cam s={cam}/>
      <Backdrop time={t} aspect={aspect} glow={[glowP.x, glowP.y]} glowI={reveal * (0.8 + 0.3 * sSm * singing) * (1 - 0.8 * seg(t, T.dissolve, T.lock))} shafts={0.9} fog={reveal * 0.4 + 0.02} fogCol="#1a120b" glowCol="#e9a544"/>
      {/* far bokeh: out-of-focus lights of the garden, gold with a few rose blooms (gol-o-bolbol) */}
      <Dust time={t} h={height} focus={R * 0.22} count={70} size={2.6} alpha={reveal * 0.5} center={[-1, 0.6, -7]} box={[16, 6, 5]} wind={[0.01, 0.004, 0]} seed={3} color="#c98a3c"/>
      <Dust time={t} h={height} focus={R * 0.22} count={16} size={3.2} alpha={reveal * 0.42} center={[1, 0.2, -6.5]} box={[14, 5, 4]} wind={[0.008, 0.003, 0]} seed={9} color="#b0453d"/>
      <Dust time={t} h={height} focus={R} count={vert ? 1300 : 2200} size={1.25} alpha={reveal * 1.0 + 0.06} center={[0.3, 0.3, 0.4]} box={[7, 4, 6]} pulse={sSm * singing}/>
      <primitive object={S.branch.group}/>
      <primitive object={S.bird.group}/>
      <primitive object={S.waves.group}/>
      <primitive object={S.cloud.points}/>
    </ThreeCanvas>
    {/* the real logo resolves out of the particles */}
    <Img src={staticFile('brand/logo.jpg')} style={{position: 'absolute', width: logoPx, height: logoPx, left: width / 2 - logoPx / 2, top: logoY * height - logoPx / 2, mixBlendMode: 'screen', opacity: lockFade * fadeOut, transform: `scale(${1 + (1 - lockFade) * 0.012 + (1 - fadeOut) * 0.9})`, filter: `brightness(${1 + flash * 0.9}) blur(${(1 - lockFade) * 6 + (1 - fadeOut) * 10}px)`}}/>
    <AbsoluteFill style={{background: `radial-gradient(circle at 50% ${logoY * 100}%, rgba(255,214,140,${flash * 0.28}), transparent 55%)`, mixBlendMode: 'screen'}}/>
    {tagline && <Tagline text="هر استعداد، آوایی برای شنیدن دارد" t={t} inAt={T.lock + 0.25} outAt={T.out - 0.25} y={vert ? 0.71 : 0.885} size={vert ? 0.04 : 0.043}/>}
  </AbsoluteFill>;
};

const fallbackSong = (x: number, T: S1Timing) => {
  let v = 0; for (const p of [T.sing0 + 0.1, T.sing0 + 1.0, T.sing0 + 1.9]) { const d = x - p; if (d > 0 && d < 0.75) v = Math.max(v, Math.sin(Math.PI * d / 0.75) * (0.6 + 0.4 * Math.abs(Math.sin(d * 46)))); }
  return v;
};
