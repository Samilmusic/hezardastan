import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {Backdrop, CamState, Dust} from '../three/stage';
import {Stage3D} from '../ui/Stage3D';
import {Obj3D} from '../ui/World3D';
import {Cursor, Display, Phone, Shot, phoneH} from '../ui/Panels';
import {Tagline} from '../ui/Tagline';
import {SH} from '../lib/shots';
import {env, useAssets} from '../lib/assets';
import {keys, noise1, seg, tw, vkeys} from '../lib/math';

/**
 * Scene 2 — the logo's dust settles into a dark studio where the real website floats on a display;
 * the camera dives through the glass and travels the live pages. Local time 0 = film 12.0 s.
 */
const CW = 3840, CH = 2160, DW = 3.2, FOV = 30, DIVE = 3.359; // distance at which the 16:9 content exactly fills the frame

export const Scene2Digital: React.FC = () => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig(); const t = f / 60, aspect = width / height;
  const {analysis} = useAssets(); const beat = env(analysis.bass, t + 12);
  const p = vkeys(t, [[0, [1.9, 0.75, 11.5]], [2.5, [1.0, 0.3, 6.6], 'sine.inOut'], [4.0, [0, 0, DIVE], 'power2.in'], [9.9, [0, 0, DIVE]], [11.6, [0.2, 0.14, 7.9], 'power3.inOut'], [13.6, [0.45, 0.16, 7.5], 'sine.out']]);
  const l = vkeys(t, [[0, [0, 0, 0]], [9.9, [0, 0, 0]], [11.6, [1.25, -0.06, 0], 'power3.inOut']]);
  const inside = seg(t, 3.9, 4.0) * (1 - seg(t, 9.9, 10.0));
  const sway = 1 - inside;
  const cam: CamState = {pos: [p[0] + noise1(t * 0.3, 1) * 0.02 * sway, p[1] + noise1(t * 0.27, 2) * 0.015 * sway, p[2]], look: [l[0], l[1], l[2]], fov: FOV};

  // pages inside the display (film-local seconds)
  const pages = [
    {id: SH.homeFull, top: SH.homeTop, a: -1, scroll: keys(t, [[4.3, 0], [6.0, 0.17]], 'sine.inOut'), zoom: keys(t, [[4.0, 1], [6.0, 1.05]])},
    {id: SH.coursesFull, top: SH.coursesTop, a: 6.08, scroll: keys(t, [[6.15, 0.2], [8.0, 0.41]], 'sine.inOut'), zoom: keys(t, [[6.1, 1.08], [8.0, 1.02]])},
    {id: SH.teachersFull, top: SH.teachersTop, a: 8.08, scroll: keys(t, [[8.2, 0.0], [10.0, 0.22]], 'sine.inOut'), zoom: keys(t, [[8.1, 1.06], [10.0, 1.0]])},
    {id: SH.homeFull, top: SH.homeTop, a: 10.08, scroll: 0, zoom: 1},
  ];
  const bezel = 30, panelW = CW + bezel * 2, panelH = CH + bezel * 2;
  const dispIn = tw(t, 0.25, 1.5, 'sine.out');
  const cursor = [{t: 1.2, x: 2700, y: 1500}, {t: 3.4, x: 2250, y: 900}, {t: 5.9, x: 1890, y: 92, click: true}, {t: 6.9, x: 1500, y: 1150}, {t: 7.92, x: 1730, y: 92, click: true}, {t: 9.0, x: 1700, y: 1250}, {t: 9.94, x: 3560, y: 92, click: true}, {t: 11.5, x: 2900, y: 1300}].map(c => c.click ? {...c, t: Math.round(c.t)} : c);
  const phones = [{x: 2.52, y: -0.05, z: 0.5, ry: -0.42, id: SH.homeMobile, w: 0.98, d: 0}, {x: 3.5, y: 0.12, z: -0.1, ry: -0.5, id: SH.coursesMobile, w: 0.88, d: 0.25}];
  return <Stage3D cam={cam}
    gl={<>
      <Backdrop time={t + 12} aspect={aspect} glow={[0.5, 0.36]} glowCol="#c98a3a" glowI={0.2 * dispIn * (1 - inside)} shafts={0.25} fog={0.25} fogCol="#20160e" top="#020201" bottom="#070504"/>
      <Dust time={t + 12} h={height} focus={7} count={1500} size={1.15} alpha={0.85} center={[0, 0.3, 3]} box={[12, 6, 10]} pulse={beat}/>
    </>}
    over={<Tagline text="هنر، در دنیایی هوشمند" t={t} inAt={10.7} outAt={12.9} y={0.9} size={0.046}/>}>
    {/* pool of light under the floating display */}
    <Obj3D pos={[0.3, -1.42, 0]} rot={[-Math.PI / 2, 0, 0]} w={2000} h={1200} worldW={9} opacity={dispIn * 0.9}>
      <div style={{width: '100%', height: '100%', background: 'radial-gradient(ellipse at 50% 50%, rgba(216,165,69,0.20), rgba(216,165,69,0.05) 40%, transparent 68%)'}}/>
    </Obj3D>
    <Obj3D pos={[0, 0, 0]} w={panelW} h={panelH} worldW={(DW * panelW) / CW} opacity={dispIn}>
      <Display w={panelW} h={panelH} bezel={bezel} radius={46} sheen={0.2 + t * 0.06} glow={1}>
        <div style={{width: CW, height: CH, position: 'relative', overflow: 'hidden'}}>
          {pages.map((pg, i) => { const a = pg.a < 0 ? 1 : tw(t, pg.a, pg.a + 0.32, 'power2.out'); const gone = i < pages.length - 1 && t > pages[i + 1].a + 0.4; return a > 0 && !gone ? <div key={i} style={{position: 'absolute', inset: 0, opacity: a, transform: `scale(${1 + (1 - a) * 0.03})`}}><div style={{width: CW, height: CH, transform: `scale(${pg.zoom})`, transformOrigin: '50% 30%'}}><Shot id={pg.id} w={CW} h={CH} scroll={pg.scroll}/>{/* the site's sticky header stays in place while the page scrolls */}<div style={{position: 'absolute', left: 0, top: 0, width: CW, height: 184, overflow: 'hidden', boxShadow: '0 10px 40px rgba(0,0,0,0.35)'}}><Shot id={pg.top} w={CW} h={CH}/></div></div></div> : null; })}
          <Cursor t={t} path={cursor} size={64} show={[1.4, 11.2]}/>
        </div>
      </Display>
    </Obj3D>
    {phones.map((ph, i) => { const a = tw(t, 10.1 + ph.d, 11.5 + ph.d, 'power3.out'); const pw = 620; return <Obj3D key={i} pos={[ph.x, ph.y + (1 - a) * -0.5 + Math.sin(t * 0.9 + i * 2) * 0.02, ph.z]} rot={[0, ph.ry + (1 - a) * 0.5, 0]} w={pw} h={phoneH(pw)} worldW={ph.w} opacity={seg(t, 10.1 + ph.d, 10.6 + ph.d)}>
      <Phone w={pw} sheen={0.3 + t * 0.05 + i * 0.2}>{(sw, sh) => <Shot id={ph.id} w={sw} h={sh} scroll={i === 0 ? tw(t, 11.2, 13.6, 'sine.inOut') * 0.12 : 0}/>}</Phone>
    </Obj3D>; })}
  </Stage3D>;
};
