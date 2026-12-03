import React, {useMemo} from 'react';
import {useThree, useLoader} from '@react-three/fiber';
import {staticFile} from 'remotion';
import * as THREE from 'three';
import {mulberry} from '../lib/math';

export type CamState = {pos: [number, number, number]; look: [number, number, number]; fov: number; roll?: number};
/** Drives the R3F camera from frame-derived state (no clocks). */
export const Cam: React.FC<{s: CamState}> = ({s}) => {
  const {camera} = useThree(); const c = camera as THREE.PerspectiveCamera;
  applyCam(c, s);
  return null;
};
export const applyCam = (c: THREE.PerspectiveCamera, s: CamState) => {
  c.position.set(...s.pos); c.up.set(0, 1, 0); c.lookAt(...s.look);
  if (s.roll) c.rotateZ(s.roll);
  if (c.fov !== s.fov) { c.fov = s.fov; }
  c.near = 0.05; c.far = 200; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
};
/** A detached camera with the same state, for projecting world points to the screen in React code. */
export const makeCam = (s: CamState, aspect: number) => { const c = new THREE.PerspectiveCamera(s.fov, aspect, 0.05, 200); applyCam(c, s); return c; };
export const project = (c: THREE.PerspectiveCamera, p: THREE.Vector3) => { const v = p.clone().project(c); return {x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5, behind: v.z > 1}; };

/** Fullscreen atmospheric backdrop: deep gradient, a soft light source with volumetric shafts, drifting fog. */
export const Backdrop: React.FC<{
  time: number; glow: [number, number]; glowCol?: string; glowI?: number; shafts?: number; fog?: number; fogCol?: string;
  top?: string; bottom?: string; aspect: number; horizon?: number; horizonCol?: string; horizonI?: number; ridges?: number;
}> = ({time, glow, glowCol = '#e8a84a', glowI = 1, shafts = 1, fog = 1, fogCol = '#3a2a1c', top = '#020201', bottom = '#0a0604', aspect, horizon = -1, horizonCol = '#ffb45a', horizonI = 0, ridges = 0}) => {
  const tex = useLoader(THREE.TextureLoader, staticFile('tex/fog0.png'));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const mat = useMemo(() => new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {uT: {value: 0}, uGlow: {value: new THREE.Vector2()}, uGlowCol: {value: new THREE.Color()}, uGlowI: {value: 1}, uShafts: {value: 1}, uFog: {value: 1}, uFogCol: {value: new THREE.Color()}, uTop: {value: new THREE.Color()}, uBottom: {value: new THREE.Color()}, uAspect: {value: 1}, uTex: {value: tex}, uHor: {value: -1}, uHorCol: {value: new THREE.Color()}, uHorI: {value: 0}, uRidge: {value: 0}},
    vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy*0.5+0.5; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float uT,uGlowI,uShafts,uFog,uAspect,uHor,uHorI,uRidge; uniform vec2 uGlow; uniform vec3 uGlowCol,uFogCol,uTop,uBottom,uHorCol; uniform sampler2D uTex;
      void main(){
        vec2 p = vec2((vUv.x-0.5)*uAspect, vUv.y-0.5);
        vec3 col = mix(uBottom, uTop, smoothstep(0.0,1.0,vUv.y));
        vec2 g = vec2((uGlow.x-0.5)*uAspect, uGlow.y-0.5);
        vec2 d = p-g; float r = length(d);
        float f1 = texture2D(uTex, p*0.35 + vec2(uT*0.006, uT*0.002)).r;
        float f2 = texture2D(uTex, p*0.8 + vec2(-uT*0.011, uT*0.004) + 0.37).r;
        float fogv = (f1*0.65 + f2*0.5);
        // core + halo
        float halo = exp(-r*2.6)*0.55 + exp(-r*9.0)*0.9 + 0.08/(1.0+r*r*14.0);
        // shafts: angular streaks modulated by slow noise
        float a = atan(d.y, d.x);
        float s1 = texture2D(uTex, vec2(a*0.32 + uT*0.004, 0.31 + uT*0.002)).r;
        float s2 = texture2D(uTex, vec2(a*0.9 - uT*0.006, 0.73)).r;
        float shaft = pow(s1*0.75+s2*0.35, 1.5) * exp(-r*2.1) * smoothstep(0.0,0.3,r) * 0.5;
        col += uGlowCol * uGlowI * (halo*(0.55+0.6*fogv) + shaft*uShafts*1.3);
        col += uFogCol * uFog * fogv * (0.35 + 0.65*smoothstep(0.9,0.0,vUv.y));
        // warm horizon band (sunrise)
        float hb = exp(-pow((vUv.y-uHor)*3.2,2.0)); col += uHorCol*uHorI*hb*(0.7+0.5*fogv);
        if (uRidge > 0.0) { // layered hills in aerial perspective, Persian-miniature style
          for (int i=0;i<4;i++){ float fi=float(i); float px = p.x*(0.22+fi*0.16) + fi*0.37 + uT*0.0015*(fi+1.0);
            float prof = texture2D(uTex, vec2(px, 0.21+fi*0.17)).r*0.7 + texture2D(uTex, vec2(px*2.7, 0.6+fi*0.11)).r*0.3;
            float hgt = uHor - 0.015 - fi*0.055 + (prof-0.35)*(0.2-fi*0.025);
            float m = smoothstep(hgt+0.0025, hgt-0.0025, vUv.y);
            vec3 rc = mix(uHorCol*uHorI*0.42 + uGlowCol*uGlowI*0.16*exp(-r*2.0), vec3(0.012,0.008,0.006), (fi+1.0)/4.0);
            rc += uFogCol*uFog*fogv*0.5*(1.0-fi/4.0);
            col = mix(col, rc, m*uRidge); }
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }), [tex]);
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g; }, []);
  const u = mat.uniforms; u.uT.value = time; u.uGlow.value.set(glow[0], 1 - glow[1]); u.uGlowCol.value.set(glowCol); u.uGlowI.value = glowI; u.uShafts.value = shafts; u.uFog.value = fog; u.uFogCol.value.set(fogCol); u.uTop.value.set(top); u.uBottom.value.set(bottom); u.uAspect.value = aspect; u.uHor.value = 1 - horizon; u.uHorCol.value.set(horizonCol); u.uHorI.value = horizonI; u.uRidge.value = ridges;
  return <mesh geometry={geo} material={mat} renderOrder={-100} frustumCulled={false}/>;
};

/** Floating golden dust with fake depth of field (out-of-focus motes become large soft discs). */
export const Dust: React.FC<{time: number; count?: number; box?: [number, number, number]; center?: [number, number, number]; focus: number; size?: number; alpha?: number; color?: string; h: number; wind?: [number, number, number]; seed?: number; pulse?: number}> = ({time, count = 1400, box = [9, 5, 9], center = [0, 0, 0], focus, size = 1, alpha = 1, color = '#f2c46d', h, wind = [0.05, 0.015, 0.02], seed = 7, pulse = 0}) => {
  const {geo, mat} = useMemo(() => {
    const r = mulberry(seed), p = new Float32Array(count * 3), s = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { p[i * 3] = r(); p[i * 3 + 1] = r(); p[i * 3 + 2] = r(); s[i * 4] = r(); s[i * 4 + 1] = r(); s[i * 4 + 2] = r(); s[i * 4 + 3] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {uT: {value: 0}, uBox: {value: new THREE.Vector3()}, uCenter: {value: new THREE.Vector3()}, uFocus: {value: 3}, uSize: {value: 1}, uAlpha: {value: 1}, uCol: {value: new THREE.Color()}, uH: {value: 1080}, uWind: {value: new THREE.Vector3()}, uPulse: {value: 0}},
      vertexShader: `attribute vec4 aSeed; uniform float uT,uFocus,uSize,uH,uPulse; uniform vec3 uBox,uCenter,uWind; varying float vA; varying float vBlur;
        void main(){
          vec3 p = position + uWind*uT*(0.5+aSeed.x) / uBox * 3.0;
          p.x += sin(uT*0.31*(0.5+aSeed.y) + aSeed.z*6.28)*0.02; p.y += cos(uT*0.23*(0.6+aSeed.w) + aSeed.x*6.28)*0.025;
          p = (fract(p)-0.5)*uBox + uCenter;
          vec4 mv = viewMatrix * vec4(p,1.0); float d = -mv.z;
          float coc = abs(d-uFocus)/max(uFocus,0.001);
          float base = (0.006 + 0.012*aSeed.w*aSeed.w) * uSize;
          float sz = base * (1.0 + coc*7.0);
          gl_PointSize = clamp(sz * uH / max(d,0.2), 1.0, uH*0.09);
          float tw = 0.55 + 0.45*sin(uT*(0.8+aSeed.x*2.2) + aSeed.y*30.0);
          vA = tw * (0.9 + uPulse*aSeed.z*1.5) / (1.0 + coc*coc*26.0) * smoothstep(0.15,0.6,d);
          vBlur = clamp(coc*2.0,0.0,1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `precision highp float; uniform vec3 uCol; uniform float uAlpha; varying float vA; varying float vBlur;
        void main(){ vec2 c = gl_PointCoord-0.5; float r = length(c)*2.0; if (r>1.0) discard;
          float sharp = exp(-r*r*5.0); float bokeh = smoothstep(1.0,0.82,r)*(0.7+0.3*smoothstep(0.5,0.95,r));
          float a = mix(sharp, bokeh, vBlur) * vA * uAlpha; gl_FragColor = vec4(uCol*a, a); }`,
    });
    return {geo: g, mat: m};
  }, [count, seed]);
  const u = mat.uniforms; u.uT.value = time; u.uBox.value.set(...box); u.uCenter.value.set(...center); u.uFocus.value = focus; u.uSize.value = size; u.uAlpha.value = alpha; u.uCol.value.set(color); u.uH.value = h; u.uWind.value.set(...wind); u.uPulse.value = pulse;
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5}/>;
};
