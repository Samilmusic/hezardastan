import React from 'react';
import {AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

/** Final grade applied over every shot: drifting haze, vignette and a fine film grain. */
export const FilmLook: React.FC<{haze?: number; vignette?: number; grain?: number}> = ({haze = 0.055, vignette = 0.75, grain = 0.085}) => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig(); const t = f / 60, s = height / 2160;
  const g = Math.floor(f / 2) % 6; // grain refreshes at 30 Hz like film scanned on twos
  const ox = ((f * 7919) % 512) * s, oy = ((f * 6131) % 512) * s;
  return <AbsoluteFill style={{pointerEvents: 'none'}}>
    {haze > 0 && [0, 1].map(i => <div key={i} style={{position: 'absolute', inset: '-20%', backgroundImage: `url(${staticFile(`tex/fog${i}.png`)})`, backgroundSize: `${(i ? 190 : 140)}% auto`, backgroundPosition: `${(i ? -1 : 1) * t * 0.9 + i * 30}% ${50 + Math.sin(t * 0.13 + i) * 6}%`, mixBlendMode: 'screen', opacity: haze * (i ? 0.7 : 1), filter: 'sepia(0.9) saturate(1.6) hue-rotate(-12deg)'}}/>)}
    <AbsoluteFill style={{background: `radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,${vignette * 0.55}) 85%, rgba(0,0,0,${vignette}) 115%)`}}/>
    <AbsoluteFill style={{backgroundImage: `url(${staticFile(`tex/grain${g}.png`)})`, backgroundSize: `${768 * s}px ${768 * s}px`, backgroundPosition: `${ox}px ${oy}px`, mixBlendMode: 'overlay', opacity: grain}}/>
  </AbsoluteFill>;
};
