import React, {createContext, useContext} from 'react';
import * as THREE from 'three';
import {useVideoConfig} from 'remotion';
import {CamState, makeCam} from '../three/stage';

/**
 * DOM panels in true 3-D, driven by the same camera as the WebGL layer (the CSS3DRenderer technique,
 * done declaratively so every frame is a pure function of the camera state). 1 world unit = `ppu` CSS px
 * of panel content, so 4K captures stay razor sharp however the camera moves.
 */
const Ctx = createContext<any>(null);
const e = (n: number) => (Math.abs(n) < 1e-10 ? 0 : n);
const camCss = (m: THREE.Matrix4) => { const a = m.elements; return `matrix3d(${e(a[0])},${e(-a[1])},${e(a[2])},${e(a[3])},${e(a[4])},${e(-a[5])},${e(a[6])},${e(a[7])},${e(a[8])},${e(-a[9])},${e(a[10])},${e(a[11])},${e(a[12])},${e(-a[13])},${e(a[14])},${e(a[15])})`; };
const objCss = (m: THREE.Matrix4) => { const a = m.elements; return `matrix3d(${e(a[0])},${e(a[1])},${e(a[2])},${e(a[3])},${e(-a[4])},${e(-a[5])},${e(-a[6])},${e(-a[7])},${e(a[8])},${e(a[9])},${e(a[10])},${e(a[11])},${e(a[12])},${e(a[13])},${e(a[14])},${e(a[15])})`; };

type W = {cam: THREE.PerspectiveCamera; ppu: number; width: number; height: number; fovPx: number; camT: string};
export const World3D: React.FC<{cam: CamState; ppu?: number; children: React.ReactNode; style?: React.CSSProperties}> = ({cam, ppu = 1000, children, style}) => {
  const {width, height} = useVideoConfig();
  const c = makeCam(cam, width / height);
  const fovPx = (0.5 * height) / Math.tan((cam.fov * Math.PI) / 360);
  const camT = `translateZ(${fovPx}px) ${camCss(c.matrixWorldInverse)} translate(${width / 2}px, ${height / 2}px)`;
  return <div style={{position: 'absolute', inset: 0, overflow: 'hidden', ...style}}>
    <Ctx.Provider value={{cam: c, ppu, width, height, fovPx, camT} as W}>{children}</Ctx.Provider>
  </div>;
};

/**
 * A DOM element placed in the 3-D world. `w`×`h` are its CSS pixel size, `worldW` its width in world units.
 * Each object carries its own perspective + camera transform and is painted in order of distance from
 * the camera (painter's algorithm), which is deterministic in headless software rendering.
 */
export const Obj3D: React.FC<{pos: [number, number, number]; rot?: [number, number, number]; w: number; h: number; worldW: number; children: React.ReactNode; opacity?: number; style?: React.CSSProperties}> = ({pos, rot = [0, 0, 0], w, h, worldW, children, opacity = 1, style}) => {
  const W = useContext(Ctx) as unknown as W;
  const s = worldW / w;
  const P = new THREE.Vector3(...pos);
  const m = new THREE.Matrix4().compose(P, new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')), new THREE.Vector3(s, s, s));
  if (opacity <= 0.001) return null;
  const depth = P.clone().applyMatrix4(W.cam.matrixWorldInverse).z; // negative in front of the camera
  if (depth > -0.06) return null;
  return <div style={{position: 'absolute', inset: 0, perspective: W.fovPx, zIndex: Math.round(100000 + depth * 500), pointerEvents: 'none'}}>
    <div style={{position: 'absolute', width: W.width, height: W.height, transformStyle: 'preserve-3d', transform: W.camT}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: w, height: h, transform: `translate(-50%,-50%) ${objCss(m)}`, opacity, ...style}}>{children}</div>
    </div>
  </div>;
};
export const useWorld = () => useContext(Ctx);
