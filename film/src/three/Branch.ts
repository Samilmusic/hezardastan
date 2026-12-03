import * as THREE from 'three';
import {mulberry} from '../lib/math';

const VERT = `varying vec3 vN; varying vec3 vW; varying vec2 vUv; attribute float aLeaf; varying float vLeaf; uniform float uT;
  void main(){ vUv=uv; vLeaf=aLeaf; vec3 p=position; if(aLeaf>0.5){ float s=sin(uT*1.7+position.x*3.0+position.z*5.0); p.y += s*0.012*uv.y; p.x += s*0.006*uv.y; }
    vec4 w=modelMatrix*vec4(p,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG = `precision highp float; varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying float vLeaf; uniform vec3 uKeyDir,uKeyCol,uRimCol; uniform float uExposure;
  float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  void main(){ vec3 N=normalize(vN); vec3 V=normalize(cameraPosition-vW); if(dot(N,V)<0.0) N=-N;
    vec3 alb; float trans=0.0;
    if(vLeaf>0.5){ float u=vUv.x*2.0-1.0; float sh=1.0-vUv.y; float edge=abs(u)-sin(3.14159*pow(vUv.y,0.7))*0.98; if(edge>0.0) discard;
      float vein=smoothstep(0.06,0.0,abs(u))+0.4*smoothstep(0.9,1.0,sin((vUv.y*9.0-abs(u)*2.2)*6.28)*0.5+0.5);
      alb=mix(vec3(0.03,0.04,0.018),vec3(0.07,0.07,0.028),vein*0.6); trans=0.22; }
    else { float bark=h(floor(vec2(vUv.x*40.0,vUv.y*260.0)))*0.5+h(floor(vec2(vUv.x*9.0,vUv.y*60.0)))*0.5; alb=vec3(0.11,0.075,0.05)*(0.55+0.7*bark); }
    float kd=max(dot(N,uKeyDir),0.0); vec3 col=alb*(uKeyCol*kd+vec3(0.03,0.035,0.05));
    col+=vec3(1.0,0.62,0.2)*alb*uKeyCol*trans*max(dot(-N,uKeyDir),0.0)*1.6;
    float fr=pow(1.0-max(dot(N,V),0.0),3.0); col+=uRimCol*fr*(vLeaf>0.5?0.12:0.9)*clamp(dot(N,uKeyDir)*0.5+0.7,0.0,1.0);
    col*=uExposure; col=(col*(2.51*col+0.03))/(col*(2.43*col+0.59)+0.14); gl_FragColor=vec4(pow(clamp(col,0.0,1.0),vec3(1.0/2.2)),1.0); }`;

/** The perch: a gnarled branch with twigs and leaves, lit by the same golden back-light as the bird. */
export class Branch {
  group = new THREE.Group(); mat: THREE.ShaderMaterial;
  constructor() {
    this.mat = new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: {uKeyDir: {value: new THREE.Vector3(0, 1, 0)}, uKeyCol: {value: new THREE.Color(2.2, 1.6, 0.8)}, uRimCol: {value: new THREE.Color(1, 0.74, 0.34)}, uExposure: {value: 1}, uT: {value: 0}}});
    const r = mulberry(11);
    const tube = (pts: number[][], r0: number, r1: number, seg = 80) => {
      const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
      const g = new THREE.TubeGeometry(c, seg, 1, 12, false); const P = g.attributes.position, fr = c.computeFrenetFrames(seg, false);
      for (let i = 0; i <= seg; i++) { const t = i / seg, rad = r0 + (r1 - r0) * t, ctr = c.getPointAt(t); for (let j = 0; j <= 12; j++) { const k = i * 13 + j, a = (j / 12) * Math.PI * 2, kn = 1 + 0.12 * Math.sin(t * 37 + j) * Math.sin(t * 11); const n = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)); P.setXYZ(k, ctr.x + n.x * rad * kn, ctr.y + n.y * rad * kn, ctr.z + n.z * rad * kn); } }
      g.computeVertexNormals(); g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(P.count), 1));
      const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.group.add(m); return c;
    };
    const leaf = (at: THREE.Vector3, dir: THREE.Vector3, size: number) => {
      const g = new THREE.PlaneGeometry(size * 0.46, size, 4, 8); g.translate(0, size / 2, 0);
      const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i) / size, x = P.getX(i); P.setZ(i, -y * y * size * 0.25 + Math.abs(x) * 0.5); }
      g.computeVertexNormals(); g.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(P.count).fill(1), 1));
      const m = new THREE.Mesh(g, this.mat); m.position.copy(at); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()); m.rotateY(r() * 6.28); m.frustumCulled = false; this.group.add(m);
    };
    const main = tube([[-3.4, -0.95, 0.9], [-2.2, -0.66, 0.42], [-1.0, -0.5, 0.12], [0.18, -0.445, 0.0], [1.2, -0.5, -0.22], [2.3, -0.36, -0.7], [3.6, -0.05, -1.5]], 0.075, 0.03, 140);
    const twigs: [number, number[]][] = [[0.25, [0.5, 0.75, 0.35]], [0.38, [0.3, 0.55, -0.6]], [0.62, [0.35, 0.8, -0.25]], [0.72, [0.6, 0.45, 0.5]], [0.83, [0.3, 0.7, 0.1]], [0.14, [-0.2, 0.6, -0.5]]];
    for (const [t, d] of twigs) {
      const a = main.getPointAt(t), dv = new THREE.Vector3(...(d as [number, number, number])), len = 0.5 + r() * 0.5;
      const b = a.clone().addScaledVector(dv, len * 0.5).add(new THREE.Vector3(0, 0.05, 0)), c2 = a.clone().addScaledVector(dv, len).add(new THREE.Vector3((r() - 0.5) * 0.2, 0.18, (r() - 0.5) * 0.2));
      const tw = tube([[a.x, a.y, a.z], [b.x, b.y, b.z], [c2.x, c2.y, c2.z]], 0.022, 0.006, 24);
      for (let k = 0; k < 5; k++) { const u = 0.3 + k * 0.17, p = tw.getPointAt(Math.min(1, u)); leaf(p, new THREE.Vector3((r() - 0.5) * 1.6, 0.3 + r() * 0.6, (r() - 0.5) * 1.6), 0.16 + r() * 0.12); }
    }
  }
}
