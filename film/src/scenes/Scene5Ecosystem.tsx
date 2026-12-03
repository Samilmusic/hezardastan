import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {Backdrop, CamState, Dust, makeCam, project} from '../three/stage';
import {Stage3D} from '../ui/Stage3D';
import {Obj3D} from '../ui/World3D';
import {Display, Shot} from '../ui/Panels';
import {Tagline} from '../ui/Tagline';
import {SH} from '../lib/shots';
import {C, FONT_DISPLAY, FONT_TEXT} from '../lib/theme';
import {env, useAssets} from '../lib/assets';
import {noise1, seg, tw, vkeys, VKey} from '../lib/math';

/**
 * Scene 5 — one academy, one connected ecosystem. Four portals (student, teacher, reception, management)
 * float as layers of real interface; the camera visits each on the music's 4-second phrases, then
 * rises to show them all tied to one centre. Local 0 = film 57.0 s.
 */
export const ROLES = [
  {key: 'student', name: 'هنرجو', sub: 'کلاس‌ها، شهریه، تمرین و پیشرفت', x: 7.8},
  {key: 'teacher', name: 'استاد', sub: 'تقویم کلاس‌ها، وضعیت جلسات، دستمزد', x: 2.6},
  {key: 'secretary', name: 'پذیرش', sub: 'هنرجویان، تقویم کلاس‌ها، غیبت و جبرانی', x: -2.6},
  {key: 'admin', name: 'مدیریت', sub: 'نمای مالی، تأیید ثبت‌نام، اساتید و هزینه‌ها', x: -7.8},
];
const arc = (x: number) => ({z: (x * x) / 55, ry: -x / 22});
export const Scene5Ecosystem: React.FC = () => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig(); const t = f / 60, aspect = width / height;
  const {analysis} = useAssets(); const rms = env(analysis.rms, t + 57), bass = env(analysis.bass, t + 57);
  const pk: VKey[] = [[0, [ROLES[0].x + 1.3, 0.35, 8.6]]], lk: VKey[] = [[0, [ROLES[0].x, 0.1, 0]]];
  ROLES.forEach((r, i) => { const a = i * 4, z = arc(r.x).z;
    pk.push([a + 0.25, [r.x + 0.55, 0.12, z + 6.4], 'power3.inOut'], [a + 3.0, [r.x - 0.45, 0.02, z + 5.9], 'sine.inOut']);
    lk.push([a + 0.25, [r.x - 0.1, 0.02, z - 0.4], 'power3.inOut'], [a + 3.0, [r.x - 0.2, 0.0, z - 0.4], 'sine.inOut']); });
  pk.push([16.6, [0, 1.6, 22.5], 'power3.inOut'], [20.6, [0, 2.2, 24.5], 'sine.out']); lk.push([16.6, [0, 0.45, 0], 'power3.inOut']);
  const p = vkeys(t, pk), l = vkeys(t, lk);
  const cam: CamState = {pos: [p[0] + noise1(t * 0.3, 1) * 0.03, p[1] + noise1(t * 0.26, 2) * 0.02, p[2]], look: [l[0], l[1], l[2]], fov: 30};
  const C3 = makeCam(cam, aspect);
  const wide = tw(t, 15.4, 16.8, 'sine.inOut'), gone = tw(t, 18.4, 19.9, 'power2.in');
  const hub = project(C3, new THREE.Vector3(0, -3.1, 3.5));
  const W = 1920, H = 1080;
  return <Stage3D cam={cam}
    gl={<>
      <Backdrop time={t + 57} aspect={aspect} glow={[0.5, 0.42]} glowCol="#cf943f" glowI={0.2 + bass * 0.12 + wide * 0.15} shafts={0.4} fog={0.3} fogCol="#1e150e" top="#020201" bottom="#080504"/>
      <Dust time={t + 57} h={height} focus={7} count={2200} size={1.2} alpha={0.85} center={[0, 0.5, 4]} box={[30, 8, 14]} pulse={rms}/>
    </>}
    over={<>
      {/* threads of light tying every portal to one centre */}
      <svg width={width} height={height} style={{position: 'absolute', inset: 0, mixBlendMode: 'screen', opacity: wide * (1 - gone)}}>
        {ROLES.map((r, i) => { const a = project(C3, new THREE.Vector3(r.x, -1.25, arc(r.x).z)), g = tw(t, 16.2 + i * 0.12, 17.6 + i * 0.12, 'power2.inOut'); const x0 = hub.x * width, y0 = hub.y * height, x1 = a.x * width, y1 = a.y * height, len = Math.hypot(x1 - x0, y1 - y0) * 1.25;
          return <path key={i} d={`M${x0} ${y0} C ${x0} ${y0 - (y0 - y1) * 0.55}, ${x1} ${y1 + (y0 - y1) * 0.6}, ${x1} ${y1}`} fill="none" stroke={C.gold} strokeWidth={height * 0.0016} strokeDasharray={len} strokeDashoffset={len * (1 - g)} style={{filter: `drop-shadow(0 0 ${height * 0.006}px ${C.gold})`}}/>; })}
        <circle cx={hub.x * width} cy={hub.y * height} r={height * (0.012 + bass * 0.004)} fill={C.goldHi} style={{filter: `drop-shadow(0 0 ${height * 0.02}px ${C.gold})`}}/>
        <circle cx={hub.x * width} cy={hub.y * height} r={height * (0.03 + ((t * 0.5) % 1) * 0.03)} fill="none" stroke={C.gold} strokeWidth={height * 0.001} opacity={1 - ((t * 0.5) % 1)}/>
      </svg>
      <Tagline text="یک آموزشگاه، یک اکوسیستم هوشمند" t={t} inAt={16.3} outAt={18.7} y={0.14} size={0.05}/>
    </>}>
    {ROLES.map((r, i) => {
      const a = i * 4, {z, ry} = arc(r.x), ids = SH.eco[r.key];
      const near = seg(t, a - 0.9, a + 0.2) * (1 - seg(t, a + 3.2, a + 4.4)), vis = Math.max(near, wide);
      if (t < a - 1.2 && wide <= 0) return null;
      const e = (d: number) => Math.max(tw(t, a + d, a + d + 1.0, 'power3.out'), wide), o = (1 - gone);
      const dim = (1 - near) * (1 - wide) * 0.6;
      const life = (t - a) / 4;
      return <React.Fragment key={r.key}>
        <Obj3D pos={[r.x, 0.0, z]} rot={[0, ry, 0]} w={W + 30} h={H + 30} worldW={3.1} opacity={Math.max(seg(t, a - 1.1, a - 0.2), wide) * o} style={{filter: gone > 0 ? `blur(${gone * 14}px) brightness(${1 + gone * 1.5})` : undefined}}>
          <Display w={W + 30} h={H + 30} sheen={0.2 + life * 0.4} glow={1 + rms} dim={dim}><Shot id={ids[0]} w={W} h={H} zoom={1 + near * 0.02 * Math.max(0, life)}/></Display>
        </Obj3D>
        <Obj3D pos={[r.x + 2.15, 0.78 + (1 - e(0.35)) * 0.5, z - 1.3 + (1 - e(0.35)) * -2]} rot={[0, ry - 0.3, 0]} w={W + 30} h={H + 30} worldW={2.3} opacity={e(0.35) * vis * o} style={{filter: gone > 0 ? `blur(${gone * 14}px)` : undefined}}>
          <Display w={W + 30} h={H + 30} sheen={0.5 + life * 0.3} dim={dim + 0.12 * (1 - wide)}><Shot id={ids[1]} w={W} h={H}/></Display>
        </Obj3D>
        <Obj3D pos={[r.x - 2.2, -0.62 - (1 - e(0.7)) * 0.5, z - 0.9 + (1 - e(0.7)) * -2]} rot={[0, ry + 0.32, 0]} w={W + 30} h={H + 30} worldW={2.3} opacity={e(0.7) * vis * o} style={{filter: gone > 0 ? `blur(${gone * 14}px)` : undefined}}>
          <Display w={W + 30} h={H + 30} sheen={0.7 + life * 0.3} dim={dim + 0.12 * (1 - wide)}><Shot id={ids[2]} w={W} h={H}/></Display>
        </Obj3D>
        <Obj3D pos={[r.x, 1.32 + wide * 0.75, z + 0.3]} rot={[0, ry, 0]} w={2200} h={260} worldW={3.4 + wide * 1.6} opacity={Math.max(tw(t, a + 0.3, a + 1.2) * near, wide) * o}>
          <div style={{direction: 'rtl', textAlign: 'center', width: '100%', whiteSpace: 'nowrap'}}><span style={{fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 120, color: C.goldHi, textShadow: '0 4px 30px rgba(0,0,0,0.9)'}}>{r.name}</span><span style={{fontFamily: FONT_TEXT, fontWeight: 300, fontSize: 54, color: C.cream, opacity: 0.75 * (1 - wide), marginRight: 44}}>{r.sub}</span></div>
        </Obj3D>
      </React.Fragment>;
    })}
  </Stage3D>;
};
