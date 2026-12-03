import React from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {Cam, CamState} from '../three/stage';
import {World3D} from './World3D';

/** One shot = one camera: a WebGL atmosphere layer and a crisp DOM interface layer seen through the same lens. */
export const Stage3D: React.FC<{cam: CamState; gl?: React.ReactNode; children?: React.ReactNode; over?: React.ReactNode; glOver?: React.ReactNode}> = ({cam, gl, children, over, glOver}) => {
  const {width, height} = useVideoConfig();
  return <AbsoluteFill style={{background: '#000'}}>
    <ThreeCanvas width={width} height={height} linear flat gl={{antialias: true, alpha: false}} camera={{fov: cam.fov, position: cam.pos}}><Cam s={cam}/>{gl}</ThreeCanvas>
    <World3D cam={cam}>{children}</World3D>
    {glOver && <AbsoluteFill style={{mixBlendMode: 'screen', pointerEvents: 'none'}}><ThreeCanvas width={width} height={height} linear flat gl={{antialias: true, alpha: false}} camera={{fov: cam.fov, position: cam.pos}}><Cam s={cam}/>{glOver}</ThreeCanvas></AbsoluteFill>}
    {over}
  </AbsoluteFill>;
};
