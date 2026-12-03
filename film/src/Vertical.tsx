import React from 'react';
import {AbsoluteFill, Audio, Freeze, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {AssetProvider} from './lib/assets';
import {Scene1Birth} from './scenes/Scene1Birth';
import {Scene6Finale} from './scenes/Scene6Finale';
import {VChat, VEco, VInstruments, VSite} from './scenes/Vertical';
import {FilmLook} from './ui/FilmLook';
import {Tagline} from './ui/Tagline';
import {SH} from './lib/shots';
import {C, FONT_TEXT} from './lib/theme';
import {seg, tw} from './lib/math';

const F = (s: number) => Math.round(s * 60);
const Part: React.FC<{from: number; to: number; t: number; children: React.ReactNode; fadeIn?: number}> = ({from, to, t, children, fadeIn = 0.3}) =>
  t >= from - 0.02 && t < to + 0.35 ? <Sequence from={F(from)} layout="none"><AbsoluteFill style={{opacity: tw(t, from, from + fadeIn, 'sine.inOut')}}>{children}</AbsoluteFill></Sequence> : null;

/** Instagram Reel — 30 s, 1080×1920, cut to its own arrangement of the score. */
export const Reel: React.FC<{audio?: boolean}> = ({audio = true}) => {
  const t = useCurrentFrame() / 60;
  return <AssetProvider analysis="analysis_reel30.json">
    <AbsoluteFill style={{background: '#000'}}>
      {t < 5.4 && <Sequence from={0} layout="none"><Scene1Birth tagline={false} T={{reveal: 0.15, revealDur: 1.0, sing0: 0.9, sing1: 2.95, wings: 2.85, fly: 3.1, dissolve: 3.3, lock: 4.0, out: 4.75}}/></Sequence>}
      <Part from={5} to={11} t={t}><VSite at={5} dur={6.3} taps={[2, 4]} ids={SH.vSite} tagline="هنر، در دنیایی هوشمند"/></Part>
      <Part from={11} to={17} t={t}><VInstruments at={11} dur={6.3} slots={[{slug: 'piano', t: 0}, {slug: 'violin', t: 1.5}, {slug: 'tar', t: 3}, {slug: 'santoor', t: 4.5}]} tagline="از اولین نت، تا ساختن یک آینده"/></Part>
      <Part from={17} to={23} t={t}><VChat at={17} dur={6.3} steps={[0, 1.0, 2.5, 4.0, 5.2]} ids={SH.vChat} tagline="هزارآوا؛ همراه هوشمند شما"/></Part>
      <Part from={23} to={27} t={t}><VEco at={23} dur={4.3} hits={[0, 2]} tagline="یک آموزشگاه، یک اکوسیستم هوشمند"/></Part>
      <Part from={27} to={30} t={t} fadeIn={0.25}><Scene6Finale audioAt={27} T={{form: -9, bird: -8, bloom: -0.2, logo: 0.0, word: 0.8, tag: 1.2, url: 1.6, end: 3.0}}/></Part>
      <FilmLook/>
      <AbsoluteFill style={{background: '#000', opacity: 1 - seg(t, 0, 0.3)}}/>
    </AbsoluteFill>
    {audio && <Audio src={staticFile('audio/score_reel30.wav')}/>}
  </AssetProvider>;
};

/** Instagram Story — 15 s, 1080×1920. */
export const Story: React.FC<{audio?: boolean}> = ({audio = true}) => {
  const t = useCurrentFrame() / 60;
  return <AssetProvider analysis="analysis_story15.json">
    <AbsoluteFill style={{background: '#000'}}>
      {t < 4.4 && <Sequence from={0} layout="none"><Scene1Birth tagline={false} T={{reveal: -0.5, revealDur: 0.9, sing0: 0.25, sing1: 2.3, wings: 2.15, fly: 2.35, dissolve: 2.5, lock: 3.0, out: 3.75}}/></Sequence>}
      <Part from={4} to={5.5} t={t}><VSite at={4} dur={1.8} taps={[]} ids={SH.vSite.slice(0, 1)}/></Part>
      <Part from={5.5} to={7} t={t} fadeIn={0.2}><VInstruments at={5.5} dur={1.8} slots={[{slug: 'tar', t: 0}]}/></Part>
      <Part from={7} to={10.5} t={t}><VChat at={7} dur={3.8} steps={[0, 0.6, 1.8]} ids={SH.vChat.slice(0, 3)} tagline="هزارآوا؛ همراه هوشمند شما" tagAt={0.3}/></Part>
      <Part from={10.5} to={15} t={t} fadeIn={0.25}><Scene6Finale audioAt={10.5} T={{form: -9, bird: -8, bloom: -0.2, logo: 0.0, word: 1.1, tag: 1.7, url: 2.3, end: 4.5}}/></Part>
      <FilmLook/>
    </AbsoluteFill>
    {audio && <Audio src={staticFile('audio/score_story15.wav')}/>}
  </AssetProvider>;
};

/** Promotional thumbnail: the singing nightingale, its voice, and the academy's mark. */
export const Thumb: React.FC = () => {
  const {width, height} = useVideoConfig();
  const L = height * 0.6;
  return <AssetProvider analysis="none.json">
    <AbsoluteFill style={{background: '#000'}}>
      <Scene1Birth tagline={false} forceSong={0.95}/>
      <AbsoluteFill style={{background: 'linear-gradient(90deg, rgba(0,0,0,0) 38%, rgba(3,2,1,0.72) 70%, rgba(3,2,1,0.9) 100%)'}}/>
      <Img src={staticFile('brand/logo.jpg')} style={{position: 'absolute', right: width * 0.055, top: height * 0.1, width: L, height: L, mixBlendMode: 'screen'}}/>
      <Tagline text="جایی که هنر با آینده ملاقات می‌کند" t={10} inAt={0} outAt={99} x={1 - 0.055 - (L / width) / 2} y={0.775} size={0.03} line/>
      <div style={{position: 'absolute', right: width * 0.055, width: L, top: height * 0.86, textAlign: 'center', fontFamily: FONT_TEXT, fontWeight: 300, fontSize: height * 0.026, letterSpacing: '0.22em', color: C.gold, direction: 'ltr'}}>avayehezardastan.com</div>
      <FilmLook grain={0.06}/>
    </AbsoluteFill>
  </AssetProvider>;
};
