import * as THREE from 'three';
import {clamp, hash, lerp, noise1, smooth} from '../lib/math';

/**
 * A fully procedural nightingale (Luscinia megarhynchos — the «هزاردستان» of Persian poetry).
 * One spine-swept body surface, articulated wings built from individual flight feathers and coverts,
 * a fanned tail, beak that opens when singing, a throat that swells with the song.
 * Everything is rebuilt on the CPU per frame from a pose, so the render is deterministic.
 */
export type BirdPose = {
  time: number;       // seconds, drives feather flutter + breathing
  spread: number;     // 0 folded … 1 fully open wings
  flap: number;       // radians, + raises the wings
  sing: number;       // 0…1 beak opening
  throat: number;     // 0…1 throat swell
  headYaw: number;    // radians
  headPitch: number;  // radians (+ looks up)
  tailFan: number;    // 0…1
  tailLift: number;   // radians
  legs: number;       // 1 standing … 0 tucked
  wind: number;       // 0…1 feather flutter strength
};
export const restPose: BirdPose = {time: 0, spread: 0, flap: 0, sing: 0, throat: 0, headYaw: 0, headPitch: 0, tailFan: 0, tailLift: 0, legs: 1, wind: 0.4};

const SPINE: [number, number, number][] = [
  // x, y, radius
  [-0.5, -0.03, 0.03], [-0.38, -0.012, 0.105], [-0.17, 0.0, 0.185], [0.04, 0.02, 0.208], [0.21, 0.085, 0.185],
  [0.33, 0.175, 0.148], [0.42, 0.25, 0.14], [0.5, 0.287, 0.122], [0.565, 0.292, 0.072], [0.61, 0.288, 0.024],
];
const RINGS = 56, RAD = 32;
const NECK_T = 0.5; // spine parameter where the head starts to turn
const HEAD_PIVOT = new THREE.Vector3(0.34, 0.18, 0);

const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
const spineAt = (t: number) => {
  const n = SPINE.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const a = SPINE[Math.max(0, i - 1)], b = SPINE[i], c = SPINE[i + 1], d = SPINE[Math.min(n, i + 2)];
  return [cr(a[0], b[0], c[0], d[0], f), cr(a[1], b[1], c[1], d[1], f), Math.max(0.004, cr(a[2], b[2], c[2], d[2], f))];
};

const BODY_VERT = /* glsl */ `
  varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying vec3 vL; varying float vShade; varying float vKind;
  attribute float aShade; attribute float aKind;
  void main(){
    vUv = uv; vL = position; vShade = aShade; vKind = aKind;
    vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const BODY_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying vec3 vL; varying float vShade; varying float vKind;
  uniform vec3 uKeyDir; uniform vec3 uKeyCol; uniform vec3 uFillDir; uniform vec3 uFillCol; uniform vec3 uRimCol;
  uniform float uRim; uniform float uDissolve; uniform float uExposure; uniform float uGold; uniform float uTrans;
  float h3(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
  void main(){
    // dissolve into embers
    float dn = n3(vL*9.0)*0.65 + n3(vL*27.0)*0.35;
    float edge = dn - uDissolve*1.15 + 0.08;
    if (uDissolve > 0.001 && edge < 0.0) discard;
    vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
    if (vKind > 0.5 && vKind < 1.5) { if (dot(N,V) < 0.0) N = -N; } else if (!gl_FrontFacing) N = -N;
    vec3 alb; float sheen = 0.0; float trans = 0.0;
    if (vKind < 0.5) {
      // body plumage: overlapping scallops, warm brown back, pale buff throat and belly
      float belly = vUv.x; // 0 back … 1 belly
      float wob = n3(vL*14.0)*0.9;
      vec2 g = vec2(vUv.y*64.0 + wob, atan(vL.z, vL.y-0.02)*9.0 + wob*0.7);
      g.y += mod(floor(g.x),2.0)*0.5;
      vec2 c = fract(g)-vec2(0.0,0.5);
      float sc = mix(1.0, smoothstep(0.0,0.8,c.x) * (1.0 - smoothstep(0.2,0.5,abs(c.y))*0.5), 0.45);
      float fine = n3(vL*vec3(160.0,90.0,90.0));
      vec3 back = vec3(0.36,0.235,0.13), buff = vec3(0.74,0.66,0.54);
      alb = mix(back, buff, smoothstep(0.5,0.92,belly));
      alb *= 0.74 + 0.26*sc; alb *= 0.84 + 0.3*fine;
      float er = length((vL - vec3(0.5,0.312,0.0))*vec3(1.0,1.0,0.0)); alb = mix(alb, buff*0.8, smoothstep(0.042,0.028,er)*0.3); // pale eye-ring
      alb = mix(alb, vec3(0.5,0.27,0.12), smoothstep(0.2,0.0,vUv.y)*0.6); // russet rump
    } else if (vKind < 1.5) {
      // feathers: rachis + barbs
      float u = vUv.x*2.0-1.0; float v = vUv.y;
      float barb = 0.5+0.5*sin((v*70.0 + abs(u)*26.0)*3.14159);
      float rachis = smoothstep(0.09,0.0,abs(u));
      alb = mix(vec3(0.2,0.125,0.07), vec3(0.36,0.22,0.105), vShade);
      alb *= 0.7 + 0.3*barb; alb = mix(alb, vec3(0.62,0.5,0.36), rachis*0.55);
      alb *= 0.75 + 0.25*smoothstep(1.0,0.5,abs(u)); // darker vane edge
      trans = 0.22; sheen = 0.1;
    } else if (vKind < 2.5) { alb = vec3(0.33,0.25,0.17); sheen = 0.5; }   // beak (horn)
    else if (vKind < 3.5) { alb = vec3(0.012); sheen = 3.0; }             // eye
    else { alb = vec3(0.2,0.14,0.1); }                                    // legs
    float kd = max(dot(N,uKeyDir),0.0);
    float kw = clamp(dot(N,uKeyDir)*0.5+0.5,0.0,1.0);
    float fd = clamp(dot(N,uFillDir)*0.6+0.4,0.0,1.0);
    vec3 col = alb * (uKeyCol*(kd*0.85 + kw*kw*kw*kw*0.12) + uFillCol*fd);
    // light passing through thin feathers when back-lit
    col += vec3(1.0,0.5,0.16) * alb * uKeyCol * trans * max(dot(-N,uKeyDir),0.0) * (0.25 + 2.2*uTrans) * smoothstep(0.1,0.9,vUv.y);
    float fr = pow(1.0 - max(dot(N,V),0.0), 2.2);
    float rimMask = smoothstep(-0.25,0.55,dot(N,uKeyDir));
    col += uRimCol * fr * uRim * rimMask * (0.55 + alb.r) * (vKind > 0.5 && vKind < 1.5 ? 0.3 : 1.0);
    vec3 H = normalize(uKeyDir+V); float sp = pow(max(dot(N,H),0.0), vKind>2.5?180.0:38.0);
    col += uKeyCol * sp * sheen;
    if (vKind > 2.5 && vKind < 3.5) { vec3 H2 = normalize(normalize(vec3(-0.3,0.8,0.5))+V); col += vec3(1.0,0.86,0.6)*pow(max(dot(N,H2),0.0),260.0)*1.2; }
    col = mix(col, uRimCol*(0.03+fr*0.9)*rimMask, uGold);
    // ember edge while dissolving
    if (uDissolve > 0.001) col += vec3(1.0,0.6,0.2) * smoothstep(0.07,0.0,edge) * 1.2;
    col *= uExposure; col = (col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14); // filmic
    gl_FragColor = vec4(pow(clamp(col,0.0,1.0), vec3(1.0/2.2)), 1.0);
  }`;

type Feather = {seed: number; row: number};

export class Nightingale {
  group = new THREE.Group();
  material: THREE.ShaderMaterial;
  private body: THREE.BufferGeometry;
  private feathers: THREE.BufferGeometry;
  private head = new THREE.Group();
  private upper: THREE.Mesh; private lower: THREE.Mesh;
  private legs = new THREE.Group();
  private fCount = 0;
  private static FSEG = 7;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: BODY_VERT, fragmentShader: BODY_FRAG, side: THREE.DoubleSide,
      uniforms: {
        uKeyDir: {value: new THREE.Vector3(-0.5, 0.45, -0.75).normalize()}, uKeyCol: {value: new THREE.Color(1.0, 0.72, 0.36).multiplyScalar(2.2)},
        uFillDir: {value: new THREE.Vector3(0.5, -0.1, 0.85).normalize()}, uFillCol: {value: new THREE.Color(0.5, 0.36, 0.24).multiplyScalar(0.1)}, uTrans: {value: 0},
        uRimCol: {value: new THREE.Color(1.0, 0.74, 0.34)}, uRim: {value: 2.2}, uDissolve: {value: 0}, uExposure: {value: 1}, uGold: {value: 0},
      },
    });
    // ---- body (static topology, dynamic positions)
    const nv = (RINGS + 1) * (RAD + 1);
    this.body = new THREE.BufferGeometry();
    this.body.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    this.body.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    const uv = new Float32Array(nv * 2), kind = new Float32Array(nv), shade = new Float32Array(nv);
    for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= RAD; j++) { const k = i * (RAD + 1) + j; uv[k * 2] = 0.5 - 0.5 * Math.cos((j / RAD) * Math.PI * 2); uv[k * 2 + 1] = i / RINGS; }
    this.body.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.body.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    this.body.setAttribute('aShade', new THREE.BufferAttribute(shade, 1));
    const idx: number[] = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < RAD; j++) { const a = i * (RAD + 1) + j, b = a + RAD + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    this.body.setIndex(idx);
    const bodyMesh = new THREE.Mesh(this.body, this.material); bodyMesh.frustumCulled = false;
    this.group.add(bodyMesh);

    // ---- feathers
    const per = 2 * (47 + 0) + 12; // two wings + tail
    const S = Nightingale.FSEG, fv = per * (S + 1) * 2;
    this.feathers = new THREE.BufferGeometry();
    this.feathers.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fv * 3), 3));
    this.feathers.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(fv * 3), 3));
    const fuv = new Float32Array(fv * 2), fk = new Float32Array(fv).fill(1), fs = new Float32Array(fv), fi: number[] = [];
    for (let f = 0; f < per; f++) for (let s = 0; s <= S; s++) for (let e = 0; e < 2; e++) {
      const k = (f * (S + 1) + s) * 2 + e; fuv[k * 2] = e; fuv[k * 2 + 1] = s / S; fs[k] = hash(f * 3.7);
      if (s < S && e === 0) { const a = k, b = k + 1, c = k + 2, d = k + 3; fi.push(a, c, b, b, c, d); }
    }
    this.feathers.setAttribute('uv', new THREE.BufferAttribute(fuv, 2));
    this.feathers.setAttribute('aKind', new THREE.BufferAttribute(fk, 1));
    this.feathers.setAttribute('aShade', new THREE.BufferAttribute(fs, 1));
    this.feathers.setIndex(fi);
    const fm = new THREE.Mesh(this.feathers, this.material); fm.frustumCulled = false;
    this.group.add(fm);

    // ---- head parts
    const tag = (g: THREE.BufferGeometry, k: number) => { const n = g.attributes.position.count; g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1)); g.setAttribute('aShade', new THREE.BufferAttribute(new Float32Array(n), 1)); return g; };
    const mand = (len: number, r: number, flat: number) => { const g = new THREE.ConeGeometry(r, len, 14, 4); g.rotateZ(-Math.PI / 2); g.translate(len / 2, 0, 0); g.scale(1, flat, 1); return tag(g, 2); };
    this.upper = new THREE.Mesh(mand(0.135, 0.03, 0.62), this.material); this.lower = new THREE.Mesh(mand(0.118, 0.026, 0.5), this.material);
    this.upper.position.set(0.585, 0.293, 0); this.lower.position.set(0.583, 0.281, 0);
    this.head.add(this.upper, this.lower);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(tag(new THREE.SphereGeometry(0.022, 20, 14), 3), this.material); e.position.set(0.5, 0.312, s * 0.094); this.head.add(e); }
    this.head.matrixAutoUpdate = false; this.group.add(this.head);

    // ---- legs
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(tag(new THREE.CylinderGeometry(0.007, 0.009, 0.15, 8), 4), this.material); leg.position.set(0.055, -0.255, s * 0.075); leg.rotation.z = -0.25; this.legs.add(leg);
      for (let t = 0; t < 4; t++) { const toe = new THREE.Mesh(tag(new THREE.CylinderGeometry(0.004, 0.006, 0.075, 6), 4), this.material); const a = t === 3 ? Math.PI : (t - 1) * 0.5; toe.rotation.set(0, a, Math.PI / 2 - 0.25); toe.position.set(0.075 + Math.cos(a) * 0.035, -0.33, s * 0.075 - Math.sin(a) * 0.035); this.legs.add(toe); }
    }
    this.group.add(this.legs);
    this.update(restPose);
  }

  private headMatrix(p: BirdPose, w = 1) {
    const m = new THREE.Matrix4().makeTranslation(HEAD_PIVOT.x, HEAD_PIVOT.y, HEAD_PIVOT.z);
    m.multiply(new THREE.Matrix4().makeRotationY(p.headYaw * w)).multiply(new THREE.Matrix4().makeRotationZ(p.headPitch * w));
    return m.multiply(new THREE.Matrix4().makeTranslation(-HEAD_PIVOT.x, -HEAD_PIVOT.y, -HEAD_PIVOT.z));
  }

  update(p: BirdPose) {
    // ---------- body
    const pos = this.body.attributes.position.array as Float32Array;
    const breathe = 1 + 0.012 * Math.sin(p.time * 2.1) + p.throat * 0.012;
    const v = new THREE.Vector3(), hm = [0, 0.25, 0.5, 0.75, 1].map(w => this.headMatrix(p, w));
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS, [x, y, r0] = spineAt(t), [x2, y2] = spineAt(Math.min(1, t + 0.01)), [x1, y1] = spineAt(Math.max(0, t - 0.01));
      let tx = x2 - x1, ty = y2 - y1; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      const nx = -ty, ny = tx; // in-plane normal (up)
      const ends = Math.min(1, Math.sin(Math.PI * clamp(t * 1.02)) * 6);
      const hw = smooth(clamp((t - NECK_T) / 0.22));
      const throatBump = Math.exp(-Math.pow((t - 0.6) / 0.09, 2));
      const chest = Math.exp(-Math.pow((t - 0.42) / 0.16, 2));
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const bottom = clamp(-ca);
        let r = r0 * ends ** 0.5 * (t < 0.5 ? breathe : 1);
        r *= 1 + bottom * (0.1 * chest + p.throat * 0.3 * throatBump);
        const w = 0.93 - 0.06 * hw; // slightly narrower than tall; head rounder
        v.set(x + nx * ca * r, y + ny * ca * r - bottom * 0.012 * chest, sa * r * w);
        if (hw > 0) { const q = hw * 4, qi = Math.min(3, Math.floor(q)), qf = q - qi; const va = v.clone().applyMatrix4(hm[qi]), vb = v.clone().applyMatrix4(hm[qi + 1]); v.lerpVectors(va, vb, qf); }
        const k = (i * (RAD + 1) + j) * 3; pos[k] = v.x; pos[k + 1] = v.y; pos[k + 2] = v.z;
      }
    }
    this.body.attributes.position.needsUpdate = true; this.body.computeVertexNormals();
    // fix the seam normals (first/last column are the same point)
    const nrm = this.body.attributes.normal.array as Float32Array;
    for (let i = 0; i <= RINGS; i++) { const a = i * (RAD + 1) * 3, b = (i * (RAD + 1) + RAD) * 3; for (let c = 0; c < 3; c++) { const m = nrm[a + c] + nrm[b + c]; nrm[a + c] = m; nrm[b + c] = m; } }
    this.body.attributes.normal.needsUpdate = true;

    // ---------- head
    this.head.matrix.copy(hm[4]); this.head.matrixWorldNeedsUpdate = true;
    this.upper.rotation.z = p.sing * 0.2; this.lower.rotation.z = -p.sing * 0.42;
    this.legs.visible = p.legs > 0.02; this.legs.scale.set(1, lerp(0.5, 1, p.legs), 1); this.legs.position.y = (1 - p.legs) * 0.14;

    // ---------- feathers
    this.fCount = 0;
    const s = smooth(clamp(p.spread));
    for (const sg of [-1, 1]) {
      const sh = new THREE.Vector3(0.2, 0.11, 0.15 * sg);
      const J = (f: number[], o: number[]) => new THREE.Vector3(lerp(f[0], o[0], s), lerp(f[1], o[1], s), lerp(f[2], o[2], s) * sg);
      const flapQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -p.flap * s * sg);
      const tipQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -(p.flap * 0.55 - 0.12) * s * sg);
      const E = J([-0.15, -0.02, 0.09], [-0.05, 0.0, 0.22]).applyQuaternion(flapQ).add(sh);
      const Wr = J([0.04, -0.075, 0.085], [0.08, 0.0, 0.5]).applyQuaternion(flapQ).add(sh);
      const handF = [-0.2, -0.02, -0.01], handO = [-0.12, 0.0, 0.4];
      const T = new THREE.Vector3(lerp(handF[0], handO[0], s), lerp(handF[1], handO[1], s), lerp(handF[2], handO[2], s) * sg).applyQuaternion(tipQ).applyQuaternion(flapQ).add(Wr);
      const upF = new THREE.Vector3(0, 0.45, 0.89 * sg), upO = new THREE.Vector3(0, 1, 0);
      const feather = (base: THREE.Vector3, ang: number, len: number, wid: number, q: THREE.Quaternion, lift: number, shade: number, id: number, foldDrop: number, foldY = 0, foldIn = 0.12, foldLen = 1) => {
        // direction in the wing plane: ang=0 → straight back, ang=90° → outwards
        const dO = new THREE.Vector3(-Math.cos(ang), 0, Math.sin(ang) * sg);
        const dF = new THREE.Vector3(-1, foldDrop, -foldIn * sg).normalize();
        const d = dF.lerp(dO, s).normalize().applyQuaternion(q);
        const up = upF.clone().lerp(upO, s).normalize().applyQuaternion(q);
        const b = base.clone().addScaledVector(up, lift); b.y += foldY * (1 - s);
        this.addFeather(b, d, up, len * lerp(foldLen, 1, s), wid * lerp(1.25, 1, s), shade, id + (sg > 0 ? 100 : 0), p);
      };
      const qHand = flapQ.clone().multiply(tipQ);
      // tertials (shoulder→elbow), secondaries (elbow→wrist), primaries (wrist→tip)
      for (let i = 0; i < 4; i++) { const t = i / 3; feather(sh.clone().lerp(E, t), -0.2 + t * 0.15, lerp(0.2, 0.26, t), 0.08, flapQ, 0.004, 0.45, i, -0.02, 0.0, 0.1); }
      for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9; feather(E.clone().lerp(Wr, t), 0.02 + t * 0.12, lerp(0.28, 0.33, t), 0.075, flapQ, 0.002, 0.35 + 0.1 * hash(i), 10 + i, -0.02 + t * 0.1, -0.02 + t * 0.03, 0.08 + t * 0.04, 0.95); }
      for (let i = 0; i < 10; i++) { const t = i / 9; feather(Wr.clone().lerp(T, t), lerp(0.22, 1.25, t ** 1.15), lerp(0.36, 0.3, t) * (1 - 0.25 * t * t), lerp(0.066, 0.045, t), qHand, 0.0, 0.2 + 0.1 * hash(i + 9), 20 + i, 0.1 - t * 0.04, -0.035, 0.16, 0.82); }
      // coverts: two shorter rows over the bases
      for (let i = 0; i < 14; i++) { const t = (i + 0.5) / 14; const b = t < 0.5 ? E.clone().lerp(Wr, t * 2) : Wr.clone().lerp(T, (t - 0.5) * 2 * 0.8); feather(b, 0.05 + t * 0.5, 0.15, 0.066, t < 0.5 ? flapQ : qHand, 0.01, 0.75, 40 + i, 0.0, 0.03, 0.08); }
      for (let i = 0; i < 10; i++) { const t = (i + 0.5) / 10; const b = t < 0.4 ? sh.clone().lerp(E, t / 0.4) : E.clone().lerp(Wr, (t - 0.4) / 0.6); feather(b.add(new THREE.Vector3(0.03, 0, 0)), 0.0 + t * 0.2, 0.11, 0.075, flapQ, 0.016, 0.95, 60 + i, 0.02, 0.055, 0.1); }
    }
    // tail
    const tb = new THREE.Vector3(-0.43, -0.012, 0);
    for (let i = 0; i < 12; i++) {
      const u = (i / 11) * 2 - 1, fan = (0.07 + p.tailFan * 0.5) * u;
      const d = new THREE.Vector3(-Math.cos(fan), Math.sin(p.tailLift - 0.1) - Math.abs(u) * 0.03, Math.sin(fan)).normalize();
      const tup = new THREE.Vector3(0, Math.cos(u * 0.75), Math.sin(u * 0.75));
      this.addFeather(tb.clone().add(new THREE.Vector3(0, -Math.abs(u) * 0.022, u * 0.03)), d, tup, 0.52 - Math.abs(u) * 0.06, 0.066, 0.55 + 0.25 * hash(i * 1.3), 200 + i, p);
    }
    this.feathers.attributes.position.needsUpdate = true; this.feathers.attributes.normal.needsUpdate = true;
  }

  private addFeather(base: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, len: number, wid: number, shade: number, id: number, p: BirdPose) {
    const S = Nightingale.FSEG, pos = this.feathers.attributes.position.array as Float32Array, nr = this.feathers.attributes.normal.array as Float32Array, sh = this.feathers.attributes.aShade.array as Float32Array;
    const side = new THREE.Vector3().crossVectors(dir, up).normalize(), n = new THREE.Vector3().crossVectors(side, dir).normalize();
    const f = this.fCount++;
    const fl = p.wind * (noise1(p.time * 2.3 + id * 1.7, id) * 0.6 + noise1(p.time * 6.1 + id * 0.3, id + 9) * 0.4) * 0.035;
    for (let k = 0; k <= S; k++) {
      const v = k / S, w = wid * 0.5 * Math.pow(Math.sin(Math.PI * (0.08 + v * 0.92) ** 0.75), 0.6) * (v > 0.999 ? 0.02 : 1);
      const bend = -(v * v) * len * 0.07 + fl * v * v * len * 3.2;
      for (let e = 0; e < 2; e++) {
        const i3 = ((f * (S + 1) + k) * 2 + e) * 3, sgn = e ? 1 : -1, cup = -Math.abs(sgn) * w * 0.25;
        pos[i3] = base.x + dir.x * len * v + side.x * w * sgn + n.x * (bend + cup);
        pos[i3 + 1] = base.y + dir.y * len * v + side.y * w * sgn + n.y * (bend + cup);
        pos[i3 + 2] = base.z + dir.z * len * v + side.z * w * sgn + n.z * (bend + cup);
        nr[i3] = n.x + side.x * sgn * 0.35; nr[i3 + 1] = n.y + side.y * sgn * 0.35; nr[i3 + 2] = n.z + side.z * sgn * 0.35;
        sh[(f * (S + 1) + k) * 2 + e] = shade;
      }
    }
    this.feathers.attributes.aShade.needsUpdate = true;
  }

  /** Area-weighted random points on the bird in its current pose (bird-local space). */
  samplePoints(n: number, rand: () => number): Float32Array {
    const tris: {a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; area: number}[] = [];
    this.group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    this.group.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return;
      const g = m.geometry, P = g.attributes.position, I = g.index!, mw = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      const lim = g === this.feathers ? this.fCount * Nightingale.FSEG * 6 : I.count;
      for (let i = 0; i < lim; i += 3) {
        const a = new THREE.Vector3().fromBufferAttribute(P, I.getX(i)).applyMatrix4(mw), b = new THREE.Vector3().fromBufferAttribute(P, I.getX(i + 1)).applyMatrix4(mw), c = new THREE.Vector3().fromBufferAttribute(P, I.getX(i + 2)).applyMatrix4(mw);
        const area = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).length() * 0.5;
        if (area > 1e-9) tris.push({a, b, c, area});
      }
    });
    const cum = new Float64Array(tris.length); let tot = 0; tris.forEach((t, i) => { tot += t.area; cum[i] = tot; });
    const out = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const r = rand() * tot; let lo = 0, hi = tris.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
      const t = tris[lo]; let u = rand(), v = rand(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      out[k * 3] = t.a.x + (t.b.x - t.a.x) * u + (t.c.x - t.a.x) * v; out[k * 3 + 1] = t.a.y + (t.b.y - t.a.y) * u + (t.c.y - t.a.y) * v; out[k * 3 + 2] = t.a.z + (t.b.z - t.a.z) * u + (t.c.z - t.a.z) * v;
    }
    return out;
  }
}
