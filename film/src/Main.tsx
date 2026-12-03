import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {AssetProvider} from './lib/assets';
import {Scene1Birth} from './scenes/Scene1Birth';
import {Scene2Digital} from './scenes/Scene2Digital';
import {Scene3Instruments, Wipe} from './scenes/Scene3Instruments';
import {Scene4HezarAva} from './scenes/Scene4HezarAva';
import {Scene5Ecosystem} from './scenes/Scene5Ecosystem';
import {Scene6Finale} from './scenes/Scene6Finale';
import {FilmLook} from './ui/FilmLook';
import {seg, tw} from './lib/math';

const F = (s: number) => Math.round(s * 60);
/** The 90-second film. Scene boundaries sit on whole seconds of the 60-BPM score. */
export const MainFilm: React.FC<{audio?: boolean}> = ({audio = true}) => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig(); const t = f / 60;
  const fade = (a: number, b: number) => 1 - seg(t, a, b);
  return <AssetProvider analysis="analysis_main.json">
    <AbsoluteFill style={{background: '#000'}}>
      {t >= 76 && <Sequence from={F(76)} layout="none"><Scene6Finale T={{form: 1.0, bird: 3.0, bloom: 7.25, logo: 8.0, word: 10.0, tag: 10.7, url: 11.5, end: 14}} audioAt={76}/></Sequence>}
      {t >= 56.9 && t < 77.05 && <Sequence from={F(57)} layout="none"><AbsoluteFill style={{opacity: fade(76.2, 77.0)}}><Scene5Ecosystem/></AbsoluteFill></Sequence>}
      {t >= 39.7 && t < 57.02 && <Sequence from={F(40)} layout="none"><AbsoluteFill style={{opacity: tw(t, 39.75, 40.35, 'sine.inOut')}}><Scene4HezarAva/></AbsoluteFill></Sequence>}
      {t >= 25 && t < 40.4 && <Sequence from={F(25)} layout="none"><AbsoluteFill style={{opacity: fade(39.75, 40.35)}}><Scene3Instruments/></AbsoluteFill></Sequence>}
      {t >= 11.9 && t < 25.02 && <Sequence from={F(12)} layout="none"><Scene2Digital/></Sequence>}
      {t < 12.9 && <Sequence from={0} layout="none"><Scene1Birth/></Sequence>}
      {/* cuts carried by the instruments themselves: piano keys into the instruments, a bow of light into the ecosystem */}
      <Wipe kind="keys" p={seg(t, 24.62, 25.38)} w={width} h={height}/>
      <Wipe kind="bow" p={seg(t, 56.55, 57.45)} w={width} h={height}/>
      <FilmLook/>
      <AbsoluteFill style={{background: '#000', opacity: Math.max(1 - seg(t, 0, 0.4), seg(t, 89.3, 89.9))}}/>
    </AbsoluteFill>
    {audio && <Audio src={staticFile('audio/score_main.wav')}/>}
  </AssetProvider>;
};
