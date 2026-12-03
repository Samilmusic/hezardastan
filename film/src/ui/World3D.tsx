import React, {createContext, useContext} from 'react';
import * as THREE from 'three';
import {useVideoConfig} from 'remotion';
import {CamState, makeCam} from '../three/stage';

/**
 * DOM panels in true 3-D, driven by the same camera as the WebGL layer (the CSS3DRenderer technique,
 * done declaratively so every frame is a pure function of the camera state). 1 world unit = `ppu` CSS px
 * of panel content, so 4K captures stay razor sharp however the camera moves.
 */
const Ctx = createContext<{cam: THREE.PerspectiveCamera; ppu: number}>(null as any);
const e = (n: number) => (Math.abs(n) < 1e-10 ? 0 : n);
const camCss = (m: THREE.Matrix4) => { const a = m.elements; return `matrix3d(${e(a[0])},${e(-a[1])},${e(a[2])},${e(a[3])},${e(a[4])},${e(-a[5])},${e(a[6])},${e(a[7])},${e(a[8])},${e(-a[9])},${e(a[10])},${e(a[11])},${e(a[12])},${e(-a[13])},${e(a[14])},${e(a[15])})`; };
const objCss = (m: THREE.Matrix4) => { const a = m.elements; return `matrix3d(${e(a[0])},${e(a[1])},${e(a[2])},${e(a[3])},${e(-a[4])},${e(-a[5])},${e(-a[6])},${e(-a[7])},${e(a[8])},${e(a[9])},${e(a[10])},${e(a[11])},${e(a[12])},${e(a[13])},${e(a[14])},${e(a[15])})`; };

export const World3D: React.FC<{cam: CamState; ppu?: number; children: React.ReactNode; style?: React.CSSProperties}> = ({cam, ppu = 1000, children, style}) => {
  const {width, height} = useVideoConfig();
  const c = makeCam(cam, width / height);
  const fovPx = (0.5 * height) / Math.tan((cam.fov * Math.PI) / 360);
  // scale the world so that 1 unit = ppu px, then apply the camera
  const view = c.matrixWorldInverse.clone();
  return <div style={{position: 'absolute', inset: 0, overflow: 'hidden', perspective: fovPx, ...style}}>
    <div style={{position: 'absolute', width, height, transformStyle: 'preserve-3d', transform: `translateZ(${fovPx}px) ${camCss(view)} translate(${width / 2}px, ${height / 2}px)`}}>
      <Ctx.Provider value={{cam: c, ppu}}>{children}</Ctx.Provider>
    </div>
  </div>;
};

/** A DOM element placed in the 3-D world. `w`×`h` are its CSS pixel size; `scale` = world units per CSS pixel × ppu. */
export const Obj3D: React.FC<{pos: [number, number, number]; rot?: [number, number, number]; w: number; h: number; worldW: number; children: React.ReactNode; opacity?: number; style?: React.CSSProperties}> = ({pos, rot = [0, 0, 0], w, h, worldW, children, opacity = 1, style}) => {
  const s = worldW / w;
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')), new THREE.Vector3(s, s, s));
  if (opacity <= 0.001) return null;
  return <div style={{position: 'absolute', left: 0, top: 0, width: w, height: h, transformStyle: 'preserve-3d', transform: `translate(-50%,-50%) ${objCss(m)}`, opacity, ...style}}>{children}</div>;
};
export const useWorld = () => useContext(Ctx);
