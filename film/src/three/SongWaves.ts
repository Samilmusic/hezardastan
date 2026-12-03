import * as THREE from 'three';
import {hash} from '../lib/math';

/** The nightingale's voice made visible: golden ribbons whose shape is the song's own amplitude, plus notes of light. */
export class SongWaves {
  group = new THREE.Group();
  private ribbons: THREE.BufferGeometry; private sparks: THREE.BufferGeometry;
  rmat: THREE.ShaderMaterial; smat: THREE.ShaderMaterial;
  private static R = 5; private static K = 150; private static S = 520;
  constructor() {
    const {R, K, S} = SongWaves;
    this.ribbons = new THREE.BufferGeometry();
    this.ribbons.setAttribute('position', new THREE.BufferAttribute(new Float32Array(R * K * 2 * 3), 3));
    this.ribbons.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(R * K * 2 * 2), 2));
    const idx: number[] = [];
    for (let r = 0; r < R; r++) for (let k = 0; k < K - 1; k++) { const a = (r * K + k) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.ribbons.setIndex(idx);
    this.rmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: {uAlpha: {value: 1}},
      vertexShader: `attribute vec2 aA; varying vec2 vA; void main(){ vA=aA; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`,
      fragmentShader: `precision highp float; varying vec2 vA; uniform float uAlpha; void main(){ float e = 1.0-abs(vA.x); float a = (pow(e,2.5)*0.9 + pow(e,14.0)*1.2)*vA.y*uAlpha; gl_FragColor = vec4(vec3(1.0,0.78,0.42)*a, a); }`,
    });
    const rm = new THREE.Mesh(this.ribbons, this.rmat); rm.frustumCulled = false; rm.renderOrder = 10; this.group.add(rm);
    this.sparks = new THREE.BufferGeometry();
    this.sparks.setAttribute('position', new THREE.BufferAttribute(new Float32Array(S * 3), 3));
    this.sparks.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(S * 2), 2));
    this.smat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {uH: {value: 1080}, uAlpha: {value: 1}},
      vertexShader: `attribute vec2 aA; varying float vA; uniform float uH; void main(){ vA=aA.y; vec4 mv = viewMatrix*vec4(position,1.0); gl_PointSize = clamp(aA.x*uH/max(-mv.z,0.2),1.0,uH*0.05); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `precision highp float; varying float vA; uniform float uAlpha; void main(){ vec2 c=gl_PointCoord-0.5; float r=length(c)*2.0; if(r>1.0) discard; float a=(exp(-r*r*4.0)+exp(-r*r*40.0))*vA*uAlpha; gl_FragColor=vec4(vec3(1.0,0.8,0.45)*a,a); }`,
    });
    const sp = new THREE.Points(this.sparks, this.smat); sp.frustumCulled = false; sp.renderOrder = 11; this.group.add(sp);
  }
  /** time in s; amp(t) = song envelope 0…1; origin/dir in world space. */
  update(time: number, amp: (t: number) => number, origin: THREE.Vector3, dir: THREE.Vector3, camPos: THREE.Vector3, reach = 3.2, speed = 1.5) {
    const {R, K, S} = SongWaves;
    const pos = this.ribbons.attributes.position.array as Float32Array, aa = this.ribbons.attributes.aA.array as Float32Array;
    const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(dir, up).normalize(), u2 = new THREE.Vector3().crossVectors(side, dir).normalize();
    const P = new THREE.Vector3(), Pn = new THREE.Vector3(), tan = new THREE.Vector3(), w = new THREE.Vector3(), view = new THREE.Vector3();
    const path = (r: number, s: number, out: THREE.Vector3) => {
      // s: distance along the voice; each ribbon has its own phase / plane / frequency
      // five parallel lines — a musical staff that the voice bends, like the staff in the academy's emblem
      const age = s / speed, a = amp(time - age), a2 = amp(time - age - 0.05), lane = (r - 2) * (0.012 + s * 0.035);
      const env = (a + a2) * 0.5, widen = 0.03 + s * 0.11;
      const wave = Math.sin(s * 4.2 - time * 5.0 + r * 0.22) * env * widen + Math.sin(s * 1.15 - time * 0.8) * 0.085 * s;
      const sway = Math.sin(s * 0.9 + time * 0.55 + 1.3) * 0.07 * s;
      out.copy(origin).addScaledVector(dir, s).addScaledVector(u2, s * s * 0.03 + wave + lane).addScaledVector(side, sway + lane * 0.25);
      return a;
    };
    for (let r = 0; r < R; r++) for (let k = 0; k < K; k++) {
      const s = (k / (K - 1)) * reach, a = path(r, s, P); path(r, s + 0.02, Pn);
      tan.subVectors(Pn, P).normalize(); view.subVectors(camPos, P).normalize(); w.crossVectors(tan, view).normalize();
      const fade = Math.min(1, s * 4.0) * Math.pow(1 - s / reach, 1.2), width = (0.0035 + 0.006 * a) * (0.7 + s * 0.45);
      const al = fade * (0.16 + Math.min(1, a * 1.6) * 0.84) * (r === 2 ? 1 : 0.7);
      for (let e = 0; e < 2; e++) { const i = (r * K + k) * 2 + e, sg = e ? 1 : -1; pos[i * 3] = P.x + w.x * width * sg; pos[i * 3 + 1] = P.y + w.y * width * sg; pos[i * 3 + 2] = P.z + w.z * width * sg; aa[i * 2] = sg; aa[i * 2 + 1] = al; }
    }
    this.ribbons.attributes.position.needsUpdate = true; this.ribbons.attributes.aA.needsUpdate = true;
    const sp = this.sparks.attributes.position.array as Float32Array, sa = this.sparks.attributes.aA.array as Float32Array;
    for (let i = 0; i < S; i++) {
      const life = 1.6 + hash(i) * 1.6, t0 = hash(i * 7.7) * life, ph = (time + t0) / life, born = time - (ph - Math.floor(ph)) * life, age = time - born;
      const a0 = amp(born), s = age * speed * (0.6 + 0.6 * hash(i * 3.3)), r = i % R;
      path(r, Math.min(s, reach), P);
      const j = hash(i * 13.1) * 6.28, jr = (0.02 + s * 0.12) * hash(i * 5.9);
      sp[i * 3] = P.x + Math.cos(j) * jr * side.x + Math.sin(j) * jr * u2.x; sp[i * 3 + 1] = P.y + Math.cos(j) * jr * side.y + Math.sin(j) * jr * u2.y + age * 0.03; sp[i * 3 + 2] = P.z + Math.cos(j) * jr * side.z + Math.sin(j) * jr * u2.z;
      sa[i * 2] = 0.012 + 0.03 * hash(i * 2.2) * hash(i * 9.1); sa[i * 2 + 1] = Math.min(1, a0 * 3.0) * Math.sin(Math.PI * Math.min(1, age / life)) * (s < reach ? 1 : 0);
    }
    this.sparks.attributes.position.needsUpdate = true; this.sparks.attributes.aA.needsUpdate = true;
  }
}
