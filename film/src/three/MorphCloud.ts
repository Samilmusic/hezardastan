import * as THREE from 'three';

/**
 * A cloud of luminous particles that travels from shape A to shape B through a turbulent flight.
 * Both shapes are given in local space and placed by matrices, so A can ride on the flying bird
 * while B stays locked to the screen (the logo).
 */
export class MorphCloud {
  points: THREE.Points; mat: THREE.ShaderMaterial; n: number;
  constructor(a: Float32Array, b: Float32Array, colA: Float32Array | [number, number, number], colB: Float32Array | [number, number, number], seed = 1) {
    const n = (this.n = Math.min(a.length, b.length) / 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a.slice(0, n * 3), 3));
    g.setAttribute('aB', new THREE.BufferAttribute(b.slice(0, n * 3), 3));
    const mk = (c: Float32Array | [number, number, number]) => { if (c instanceof Float32Array) return c.slice(0, n * 3); const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) o.set(c, i * 3); return o; };
    g.setAttribute('aColA', new THREE.BufferAttribute(mk(colA), 3)); g.setAttribute('aColB', new THREE.BufferAttribute(mk(colB), 3));
    const s = new Float32Array(n * 4); let r = seed * 9301 + 49297;
    for (let i = 0; i < n * 4; i++) { r = (r * 1664525 + 1013904223) >>> 0; s[i] = r / 4294967296; }
    g.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: {uMA: {value: new THREE.Matrix4()}, uMB: {value: new THREE.Matrix4()}, uT: {value: 0}, uTime: {value: 0}, uAlpha: {value: 1}, uSize: {value: 1}, uH: {value: 1080}, uTurb: {value: 1}, uPush: {value: new THREE.Vector3()}, uStagger: {value: 0.45}, uSpark: {value: 0}},
      vertexShader: `attribute vec3 aB, aColA, aColB; attribute vec4 aSeed; uniform mat4 uMA,uMB; uniform float uT,uTime,uSize,uH,uTurb,uStagger,uSpark; uniform vec3 uPush; varying vec3 vCol; varying float vA;
        vec3 flow(vec3 p, float t){ return vec3(sin(p.y*1.7+t*1.3)+sin(p.z*2.3-t*0.7), sin(p.z*1.9+t*1.1)+sin(p.x*2.1+t*0.9), sin(p.x*1.6-t*1.2)+sin(p.y*2.4+t*0.6)); }
        void main(){
          vec3 A = (uMA*vec4(position,1.0)).xyz, B = (uMB*vec4(aB,1.0)).xyz;
          float tt = clamp((uT - aSeed.x*uStagger)/(1.0-uStagger), 0.0, 1.0);
          float e = tt*tt*tt*(tt*(tt*6.0-15.0)+10.0);
          float arc = sin(3.14159*tt);
          vec3 p = mix(A, B, e);
          vec3 sd = (aSeed.yzw-0.5);
          p += (flow(A*1.3+sd*4.0, uTime*0.8+aSeed.x*6.0)*0.22 + sd*0.9) * arc * uTurb;
          p += uPush * arc * (0.5+aSeed.z);
          // idle shimmer when resting
          p += flow(p*3.0, uTime*0.6)*0.0025*(1.0-arc);
          vec4 mv = viewMatrix*vec4(p,1.0); float d = max(-mv.z, 0.15);
          float tw = 0.7+0.3*sin(uTime*(2.0+aSeed.y*5.0)+aSeed.z*40.0);
          gl_PointSize = clamp(uSize*(0.0035+0.004*aSeed.w + arc*0.006*aSeed.y)*uH/d, 1.0, uH*0.03);
          vCol = mix(aColA, aColB, e) * (1.0 + uSpark*step(0.965,aSeed.w)*3.0);
          vA = tw * (0.55 + 0.45*arc);
          gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: `precision highp float; varying vec3 vCol; varying float vA; uniform float uAlpha;
        void main(){ vec2 c = gl_PointCoord-0.5; float r = length(c)*2.0; if (r>1.0) discard; float a = exp(-r*r*3.5)*vA*uAlpha; gl_FragColor = vec4(vCol*a, a); }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 20;
  }
}

/** Matrix that pins a unit square (x,y ∈ [-0.5,0.5]) to a screen rectangle at distance d in front of the camera. */
export const screenPlane = (cam: THREE.PerspectiveCamera, cx: number, cy: number, hFrac: number, d: number) => {
  const vh = 2 * Math.tan((cam.fov * Math.PI) / 360) * d, vw = vh * cam.aspect;
  const m = new THREE.Matrix4().makeTranslation((cx - 0.5) * vw, (0.5 - cy) * vh, -d).multiply(new THREE.Matrix4().makeScale(hFrac * vh, hFrac * vh, hFrac * vh));
  return new THREE.Matrix4().multiplyMatrices(cam.matrixWorld, m);
};
