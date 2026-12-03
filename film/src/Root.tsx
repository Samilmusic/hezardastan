import React from 'react';
import {AbsoluteFill, Composition} from 'remotion';
import {BirdTest} from './BirdTest';
import {AssetProvider} from './lib/assets';
import {Scene1Birth} from './scenes/Scene1Birth';
import {FilmLook} from './ui/FilmLook';
import {Scene6Finale} from './scenes/Scene6Finale';
const S6: React.FC = () => <AssetProvider analysis="analysis_main.json"><AbsoluteFill style={{background: '#000'}}><Scene6Finale/><FilmLook/></AbsoluteFill></AssetProvider>;
const S1: React.FC = () => <AssetProvider analysis="analysis_main.json"><AbsoluteFill style={{background: '#000'}}><Scene1Birth/><FilmLook/></AbsoluteFill></AssetProvider>;
export const Root: React.FC = () => <>
  <Composition id="BirdTest" component={BirdTest} width={1920} height={1080} fps={60} durationInFrames={6}/>
  <Composition id="S1" component={S1} width={3840} height={2160} fps={60} durationInFrames={780}/>
  <Composition id="S1V" component={S1} width={1080} height={1920} fps={60} durationInFrames={780}/>
  <Composition id="S6" component={S6} width={3840} height={2160} fps={60} durationInFrames={780}/>
  <Composition id="S6V" component={S6} width={1080} height={1920} fps={60} durationInFrames={780}/>
</>;
