import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import {Nightingale, restPose} from './three/Nightingale';

export const BirdTest: React.FC = () => {
  const f = useCurrentFrame(); const {width, height} = useVideoConfig();
  const bird = useMemo(() => new Nightingale(), []);
  // 6 test poses: frame 0..5
  const poses = [
    {yaw: 0, p: {}}, {yaw: 0.9, p: {sing: 1, throat: 1, headPitch: 0.35}}, {yaw: -2.2, p: {headYaw: 0.5}},
    {yaw: 0.5, p: {spread: 1, flap: 0.5, legs: 0, tailFan: 0.8}}, {yaw: 1.57, p: {spread: 1, flap: -0.4, legs: 0, tailFan: 1}}, {yaw: 0.3, p: {spread: 0.5, flap: 0.2}},
  ];
  const P = poses[f % poses.length];
  bird.update({...restPose, time: f, ...P.p});
  bird.group.rotation.set(0, P.yaw, 0);
  bird.material.uniforms.uFillCol.value.setRGB(0.5, 0.5, 0.55);
  const camPos = f % poses.length === 4 ? [0, 2.4, 0.01] as const : [0, 0.15, 2.4] as const;
  return <AbsoluteFill style={{background: '#0a0806'}}>
    <ThreeCanvas width={width} height={height} linear flat camera={{position: camPos as any, fov: 32}} onCreated={s => s.camera.lookAt(0, 0.05, 0)}>
      <CamLook pos={camPos as any}/>
      <primitive object={bird.group}/>
    </ThreeCanvas>
  </AbsoluteFill>;
};
import {useThree} from '@react-three/fiber';
const CamLook: React.FC<{pos: [number, number, number]}> = ({pos}) => { const {camera} = useThree(); camera.position.set(...pos); camera.lookAt(0, 0.05, 0); camera.updateMatrixWorld(); return null; };
