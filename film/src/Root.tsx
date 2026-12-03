import React from 'react';
import {AbsoluteFill, Composition} from 'remotion';
import {BirdTest} from './BirdTest';
import {AssetProvider} from './lib/assets';
import {Scene1Birth} from './scenes/Scene1Birth';
import {FilmLook} from './ui/FilmLook';
import {MainFilm} from './Main';
import {Reel, Story, Thumb} from './Vertical';
import {Scene6Finale} from './scenes/Scene6Finale';
const S6: React.FC = () => <AssetProvider analysis="analysis_main.json"><AbsoluteFill style={{background: '#000'}}><Scene6Finale/><FilmLook/></AbsoluteFill></AssetProvider>;
const S1: React.FC = () => <AssetProvider analysis="analysis_main.json"><AbsoluteFill style={{background: '#000'}}><Scene1Birth/><FilmLook/></AbsoluteFill></AssetProvider>;
export const Root: React.FC = () => <>
  <Composition id="BirdTest" component={BirdTest} width={1920} height={1080} fps={60} durationInFrames={6}/>
  <Composition id="S1" component={S1} width={3840} height={2160} fps={60} durationInFrames={780}/>
  <Composition id="S1V" component={S1} width={1080} height={1920} fps={60} durationInFrames={780}/>
  <Composition id="S6" component={S6} width={3840} height={2160} fps={60} durationInFrames={780}/>
  <Composition id="S6V" component={S6} width={1080} height={1920} fps={60} durationInFrames={780}/>
  <Composition id="Main" component={MainFilm} width={3840} height={2160} fps={60} durationInFrames={5400} defaultProps={{audio: true}}/>
  <Composition id="Reel" component={Reel} width={1080} height={1920} fps={60} durationInFrames={1800} defaultProps={{audio: true}}/>
  <Composition id="Story" component={Story} width={1080} height={1920} fps={60} durationInFrames={900} defaultProps={{audio: true}}/>
  <Composition id="Thumb" component={Thumb} width={3840} height={2160} fps={60} durationInFrames={600}/>
</>;
