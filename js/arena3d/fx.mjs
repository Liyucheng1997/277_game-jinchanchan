// Spell effects in world space. Everything soft (sparks, glows, beams, smoke,
// lightning) is one instanced particle draw call; solid props use small meshes.
import { THREE } from "./stage.mjs";

const MAX = 3600;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (p) => (typeof p === "function" ? p() : p);
const colors = new Map();
const hsl = {};
// Pale hero colours turn white once effects stack, so tints are deepened first.
const col = (c) => {
  let v = colors.get(c);
  if (v) return v;
  v = new THREE.Color(c);
  v.getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.s > 0.12 && hsl.l > 0.5) v.setHSL(hsl.h, Math.min(1, hsl.s * 1.15), 0.5 + (hsl.l - 0.5) * 0.3, THREE.SRGBColorSpace);
  colors.set(c, v);
  return v;
};

const PART_VS = `
  attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iDir; attribute vec4 iMisc; // misc: size, rotation, type, add
  varying vec2 vUv; varying vec4 vCol; varying vec2 vMisc;
  void main(){
    vUv=uv; vCol=iCol; vMisc=iMisc.zw;
    vec4 c=viewMatrix*vec4(iPos,1.);
    vec2 q=position.xy;
    if(iDir.w>.5){
      vec4 e=viewMatrix*vec4(iPos+iDir.xyz,1.); vec2 ax=e.xy-c.xy; float l=length(ax); ax=l>1e-4?ax/l:vec2(1.,0.);
      vec4 m=mix(c,e,q.x+.5); vec2 n=vec2(-ax.y,ax.x);
      m.xy+=n*q.y*iMisc.x+ax*q.x*iMisc.x*.35; gl_Position=projectionMatrix*m;
    } else {
      float s=sin(iMisc.y),k=cos(iMisc.y); q=mat2(k,s,-s,k)*q; c.xy+=q*iMisc.x; gl_Position=projectionMatrix*c;
    }
  }`;
const PART_FS = `
  varying vec2 vUv; varying vec4 vCol; varying vec2 vMisc;
  void main(){
    vec2 p=vUv*2.-1.; float r=length(p), a; float t=vMisc.x; vec3 c=vCol.rgb;
    if(t<.5){ a=pow(max(0.,1.-r),1.8); c+=vCol.rgb*pow(max(0.,1.-r*1.9),2.)*1.4; }
    else if(t<1.5){ float y=abs(p.y); a=pow(max(0.,1.-y),2.2)*smoothstep(1.,.55,abs(p.x)); c=mix(c,vec3(dot(c,vec3(.45))+1.1),pow(max(0.,1.-y*2.6),2.)*.85); }
    else if(t<2.5){ float n=sin(p.x*5.+c.r*9.)*sin(p.y*6.-c.g*7.)*.18; a=smoothstep(1.,.15,r+n)*.75; }
    else if(t<3.5){ float s=max(0.,1.-abs(p.x)*7.)*max(0.,1.-abs(p.y))+max(0.,1.-abs(p.y)*7.)*max(0.,1.-abs(p.x)); a=clamp(s+pow(max(0.,1.-r),3.),0.,1.); }
    else if(t<4.5){ vec2 q=vec2(p.x,p.y*2.2); a=step(length(q-vec2(0.,.5)),1.12)*step(length(q+vec2(0.,.5)),1.12); c*=.8+.4*step(0.,p.y); }
    else { a=smoothstep(.16,.02,abs(r-.8)); }
    a*=vCol.a; if(a<.003) discard;
    gl_FragColor=vec4(c*a,a*(1.-vMisc.y));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const DECAL_FS = `
  uniform vec3 color; uniform float alpha,age,kind,spin; varying vec2 vUv;
  float ring(float r,float at,float w){ return smoothstep(w,0.,abs(r-at)); }
  void main(){
    vec2 p=vUv*2.-1.; float r=length(p); if(r>1.) discard; float an=atan(p.y,p.x)+spin; float a=0.;
    if(kind<.5){ a=ring(r,.86,.13)+pow(smoothstep(.2,.86,r),4.)*step(r,.86)*.35; }
    else if(kind<1.5){
      a=ring(r,.93,.035)+ring(r,.8,.02)*.8+ring(r,.42,.02)*.8;
      float seg=abs(fract(an/6.28318*6.)-.5)*2.; a+=step(.42,r)*step(r,.8)*smoothstep(.06,.0,abs(seg-.5)*r)*.9;
      float tick=step(.6,fract(an/6.28318*24.)); a+=step(.82,r)*step(r,.91)*tick*.55;
      vec2 q=vec2(cos(an),sin(an))*r; float tri=max(max(q.x*.5+q.y*.866,q.x*.5-q.y*.866),-q.x); a+=ring(tri,.36,.02)*.9; q=-q; tri=max(max(q.x*.5+q.y*.866,q.x*.5-q.y*.866),-q.x); a+=ring(tri,.36,.02)*.9;
      a+=.13*(1.-r)+.06; }
    else if(kind<2.5){ float n=sin(an*7.)*.1+sin(an*13.+2.)*.07; a=smoothstep(1.,.25,r+n)*.75; }
    else { a=smoothstep(1.,.0,r)*.55+ring(r,.93,.06)*.8; }
    float k=clamp(a*alpha,0.,1.); gl_FragColor=vec4(color*a*alpha,kind>1.5&&kind<2.5?a*alpha:k*.55);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const FLAT_VS = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };

const BUBBLE_MAT = (c, power = 1) => new THREE.ShaderMaterial({
  ...PREMUL, side: THREE.FrontSide,
  uniforms: { color: { value: col(c).clone() }, alpha: { value: 1 }, t: { value: 0 }, power: { value: power } },
  vertexShader: "varying vec3 n,v; varying vec3 p; void main(){ p=position; n=normalize(normalMatrix*normal); vec4 m=modelViewMatrix*vec4(position,1.); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }",
  fragmentShader: `uniform vec3 color; uniform float alpha,t,power; varying vec3 n,v,p;
    void main(){ float f=pow(clamp(1.-abs(dot(normalize(n),normalize(v))),0.,1.),3.4); float s=.5+.5*sin(p.y*9.-t*5.); float a=(f*1.25+s*.025)*alpha*power; gl_FragColor=vec4(color*a,0.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const ARC_MAT = (c) => new THREE.ShaderMaterial({
  ...PREMUL, uniforms: { color: { value: col(c).clone() }, k: { value: 0 }, sweep: { value: 2.4 } }, vertexShader: FLAT_VS,
  fragmentShader: `uniform vec3 color; uniform float k,sweep; varying vec2 vUv;
    void main(){ vec2 p=vUv*2.-1.; float r=length(p); float an=atan(p.y,p.x)+3.14159; float head=k*1.7*sweep; float d=head-an;
      float on=step(0.,d)*step(an,sweep)*smoothstep(sweep*.95,0.,d); float body=smoothstep(.52,.97,r)*step(r,.99);
      float a=on*body*(1.-smoothstep(.55,1.,k)); vec3 c=mix(color,vec3(1.7),smoothstep(.86,.98,r)*.8); gl_FragColor=vec4(c*a*1.7,a*.12);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export class FX {
  constructor(stage) {
    this.stage = stage;
    this.quality = 1;
    this.parts = [];
    this.tasks = [];
    this.meshes = [];
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = {};
    for (const [k, n] of [["iPos", 3], ["iCol", 4], ["iDir", 4], ["iMisc", 4]]) {
      const a = (this.buf[k] = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n));
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(k, a);
    }
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...PREMUL, vertexShader: PART_VS, fragmentShader: PART_FS }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    stage.scene.add(this.mesh);
    this.G = {
      plane: new THREE.PlaneGeometry(2, 2), sphere: new THREE.SphereGeometry(1, 24, 16), rock: new THREE.IcosahedronGeometry(1, 1), cone: new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0),
      arrow: new THREE.ConeGeometry(0.07, 0.42, 5).rotateX(Math.PI / 2), shaft: new THREE.CylinderGeometry(0.022, 0.022, 0.8, 5).rotateX(Math.PI / 2).translate(0, 0, -0.5),
      bullet: new THREE.CapsuleGeometry(0.05, 0.16, 3, 6).rotateX(Math.PI / 2), card: new THREE.BoxGeometry(0.34, 0.02, 0.5), rocket: new THREE.CapsuleGeometry(0.13, 0.4, 4, 10).rotateX(Math.PI / 2),
      star: this.starGeo(4, 0.34, 0.11), axe: this.starGeo(2, 0.46, 0.16), blade: new THREE.BoxGeometry(0.07, 0.02, 0.8).translate(0, 0, 0.4),
    };
    this.steel = new THREE.MeshStandardMaterial({ color: 0xdfe8f0, metalness: 0.7, roughness: 0.25, emissive: 0x445566 });
  }
  starGeo(n, a, b) {
    const s = new THREE.Shape();
    for (let i = 0; i < n * 2; i++) { const r = i % 2 ? b : a, t = (i / (n * 2)) * Math.PI * 2; s[i ? "lineTo" : "moveTo"](Math.cos(t) * r, Math.sin(t) * r); }
    return new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }).rotateX(-Math.PI / 2);
  }

  // ---------- anchors ----------
  P(o, h = 0.9) {
    if (!o) return V(0, h, 0);
    if (o.isVector3) return o.clone().setY(o.y + (h - 0.9));
    const a = this.actorOf?.(o);
    if (a) return V(a.pos.x, a.pos.y + h * (a.scaleY || 1), a.pos.z);
    const w = View.world(o.x, o.y);
    return V(w.x, h, w.z);
  }
  live(o, h = 0.9) { return () => this.P(o, h); }

  // ---------- core ----------
  part(p) {
    if (this.parts.length >= MAX * this.quality) return;
    p.max = p.life;
    p.c = p.color?.isColor ? p.color : col(p.color ?? 0xffffff);
    p.rot = p.rot ?? Math.random() * 6.28;
    this.parts.push(p);
  }
  // A glowing streak from a to b.
  seg(a, b, color, width, life, o = {}) {
    this.part({ x: a.x, y: a.y, z: a.z, dir: V().subVectors(b, a), vx: 0, vy: 0, vz: 0, life, size: width, color, type: 1, power: 1.8, shrink: o.shrink ?? 0.8, ...o });
  }
  task(life, fn, delay = 0) {
    const t = { life, max: life, fn, delay };
    this.tasks.push(t);
    return t;
  }
  after(delay, fn) { this.task(0.0001, () => {}, delay).end = fn; }
  add3d(mesh, life, fn, delay = 0) {
    mesh.visible = delay <= 0;
    mesh.renderOrder ||= 15;
    this.stage.scene.add(mesh);
    const t = this.task(life, (k, dt, task) => { mesh.visible = true; fn?.(k, dt, task); }, delay);
    t.mesh = mesh;
    return t;
  }
  n(c) { return Math.max(1, Math.round(c * this.quality)); }
  clear() {
    this.parts.length = 0;
    for (const t of this.tasks) this.drop(t);
    this.tasks.length = 0;
  }
  drop(t) {
    if (!t.mesh) return;
    this.stage.scene.remove(t.mesh);
    t.mesh.traverse((o) => { if (o.material && o.material !== this.steel) o.material.dispose?.(); if (o.userData.own) o.geometry.dispose(); });
    t.mesh = null;
  }
  update(dt) {
    let w = 0;
    const tasks = this.tasks;
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i];
      if (t.delay > 0) { t.delay -= dt; tasks[w++] = t; continue; }
      t.life -= dt;
      if (t.life <= 0 || t.stop) { try { t.end?.(); } catch (e) { console.warn("fx", e); } this.drop(t); continue; }
      t.fn(1 - t.life / t.max, dt, t);
      tasks[w++] = t;
    }
    // Tasks spawned from inside callbacks were appended past the read index.
    tasks.length = w;
    const { iPos, iCol, iDir, iMisc } = this.buf;
    let n = 0;
    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      this.parts[n] = p;
      if (p.g) p.vy -= p.g * dt;
      if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.wobble) { p.x += Math.sin(p.life * 3 + p.rot) * p.wobble * dt; p.z += Math.cos(p.life * 2.3 + p.rot) * p.wobble * dt; }
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.4; }
      if (p.spin) p.rot += p.spin * dt;
      const k = p.life / p.max, inK = 1 - k;
      const size = p.size * (p.grow ? 1 + inK * p.grow : 1) * (p.shrink ? 1 - inK * p.shrink : 1);
      const a = (p.alpha ?? 1) * (p.fade ? Math.min(1, k / 0.25, inK / p.fade) : Math.min(1, k * 1.7)), pw = p.power ?? 1.5;
      iPos.array.set([p.x, p.y, p.z], n * 3);
      iCol.array.set([p.c.r * pw, p.c.g * pw, p.c.b * pw, a], n * 4);
      if (p.streak) iDir.array.set([-p.vx * p.streak, -p.vy * p.streak, -p.vz * p.streak, 1], n * 4);
      else if (p.dir) iDir.array.set([p.dir.x, p.dir.y, p.dir.z, 1], n * 4);
      else iDir.array[n * 4 + 3] = 0;
      iMisc.array.set([size, p.rot, p.streak && !p.type ? 1 : p.type || 0, p.add ?? 1], n * 4);
      n++;
    }
    this.parts.length = n;
    this.mesh.geometry.instanceCount = n;
    for (const a of [iPos, iCol, iDir, iMisc]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  // ---------- primitives ----------
  burst(p, color, n = 14, o = {}) {
    const speed = o.speed ?? 3.5, base = o.dir ? Math.atan2(o.dir.x, o.dir.z) : 0;
    for (let i = 0, m = this.n(n); i < m; i++) {
      const a = o.dir ? base + (Math.random() - 0.5) * (o.spread ?? 1) : Math.random() * 6.283, e = (Math.random() - 0.25) * (o.pitch ?? 1.4), v = speed * (0.35 + Math.random() * 0.65);
      this.part({ x: p.x + (Math.random() - 0.5) * (o.jitter || 0), y: p.y, z: p.z + (Math.random() - 0.5) * (o.jitter || 0), vx: Math.sin(a) * Math.cos(e) * v, vy: Math.sin(e) * v + (o.up || 0), vz: Math.cos(a) * Math.cos(e) * v,
        life: (o.life ?? 0.6) * (0.55 + Math.random() * 0.6), size: (o.size ?? 0.22) * (0.6 + Math.random() * 0.8), color, g: o.g, drag: o.drag ?? 2, streak: o.streak, grow: o.grow, shrink: o.shrink ?? (o.grow ? 0 : 0.6),
        type: o.type, add: o.add, alpha: o.alpha, power: o.power ?? 1.6, spin: o.spin, floor: o.floor });
    }
  }
  smoke(p, color, n = 8, o = {}) { this.burst(p, color, n, { speed: 1.4, life: 1.1, size: 0.75, grow: 1.3, type: 2, add: 0, alpha: 0.5, power: 1, drag: 2.5, up: 0.5, ...o }); }
  flash(p, color, size = 2, life = 0.28) { this.part({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, life, size, color, power: 1.5, alpha: 0.85, grow: 0.5 }); }
  decal(p, r, color, life, kind, fn, delay = 0) {
    const mat = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: FLAT_VS, fragmentShader: DECAL_FS, uniforms: { color: { value: col(color).clone() }, alpha: { value: 0 }, age: { value: 0 }, kind: { value: kind }, spin: { value: 0 } } });
    const m = new THREE.Mesh(this.G.plane, mat);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 8;
    const set = () => { const q = at(p); m.position.set(q.x, 0.09, q.z); };
    set();
    return this.add3d(m, life, (k, dt, t) => { if (typeof p === "function") set(); fn(k, dt, t, m, mat.uniforms); }, delay);
  }
  ring(p, r, color, life = 0.5, delay = 0) {
    this.decal(p, r, color, life, 0, (k, dt, t, m, u) => { m.scale.setScalar(r * (0.2 + 0.85 * (1 - (1 - k) ** 3))); u.alpha.value = (1 - k) * 1.25; }, delay);
  }
  rune(p, r, color, life = 2, o = {}) {
    this.decal(p, r, color, life, o.soft ? 3 : 1, (k, dt, t, m, u) => {
      const inn = Math.min(1, (t.max - t.life) * 5), out = Math.min(1, t.life * 3);
      m.scale.setScalar(r * (0.6 + 0.4 * inn));
      u.spin.value += dt * (o.spin ?? 0.8);
      u.alpha.value = inn * out * (o.alpha ?? 1) * 0.85 * (0.85 + Math.sin((t.max - t.life) * (o.pulse ?? 6)) * 0.15);
      const q = at(p);
      if (o.sparks && Math.random() < dt * 26 * this.quality) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r; this.part({ x: q.x + Math.cos(a) * d, y: 0.1, z: q.z + Math.sin(a) * d, vx: 0, vy: 1.6, vz: 0, life: 0.8, size: 0.16, color: o.sparks, power: 2.4 }); }
      if (o.snow && Math.random() < dt * 60 * this.quality) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r; this.part({ x: q.x + Math.cos(a) * d + 0.8, y: 3.4, z: q.z + Math.sin(a) * d, vx: -1.4, vy: -5, vz: 0, life: 0.65, size: 0.16, color: o.snow, power: 1.6, streak: 0.05 }); }
    }, o.delay);
  }
  scorch(p, r, color = 0x0a0605, life = 2.2) { this.decal(p, r, color, life, 2, (k, dt, t, m, u) => { m.scale.setScalar(r); u.alpha.value = Math.min(1, t.life) * 0.7; }); }
  beam(a, b, color, width = 0.4, life = 0.4, o = {}) {
    this.task(life, (k, dt) => {
      const p = at(a), q = at(b), w = width * Math.min(1, k * 8) * (1 - k * k * 0.8);
      this.part({ x: p.x, y: p.y, z: p.z, dir: V().subVectors(q, p), vx: 0, vy: 0, vz: 0, life: 0.034, size: w * 2.6, color, type: 1, power: 1.1, alpha: 0.6 });
      this.part({ x: p.x, y: p.y, z: p.z, dir: V().subVectors(q, p), vx: 0, vy: 0, vz: 0, life: 0.034, size: w, color, type: 1, power: 3.4 });
      if (o.sparks && Math.random() < dt * 70 * this.quality) { const r = Math.random(); this.part({ x: p.x + (q.x - p.x) * r, y: p.y + (q.y - p.y) * r, z: p.z + (q.z - p.z) * r, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random(), vz: (Math.random() - 0.5) * 2, life: 0.5, size: 0.2, color: o.sparks, power: 2.4 }); }
    }, o.delay);
    this.after(o.delay || 0, () => { this.stage.light(at(b), color, 26, life); this.stage.light(at(a), color, 16, life); });
  }
  bolt(a, b, color, life = 0.26, o = {}) {
    const go = () => {
      const p = at(a), q = at(b), n = 9;
      for (let pass = 0; pass < 2; pass++) {
        let last = p.clone();
        for (let i = 1; i <= n; i++) {
          const f = i / n, j = i === n ? 0 : 0.34;
          const next = p.clone().lerp(q, f).add(V((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j));
          this.seg(last, next, color, (o.width || 0.2) * (pass ? 0.55 : 1), life * (0.6 + Math.random() * 0.5), { power: 3 });
          last = next;
        }
      }
      this.stage.light(q, color, 30, 0.2);
    };
    o.delay ? this.after(o.delay, go) : go();
  }
  // Projectile heads: orb, arrow, bullet, card, shuriken, axe, spin, rocket.
  shot(a, b, color, life = 0.35, o = {}) {
    const kind = o.kind || "orb", size = o.size || 1;
    let head = null;
    if (kind !== "orb") {
      const mat = new THREE.MeshBasicMaterial({ color: col(color).clone().multiplyScalar(kind === "bullet" ? 2.4 : 1.5), toneMapped: true });
      head = new THREE.Group();
      const geo = { arrow: this.G.arrow, bullet: this.G.bullet, card: this.G.card, shuriken: this.G.star, spin: this.G.star, axe: this.G.axe, rocket: this.G.rocket }[kind] || this.G.arrow;
      head.add(new THREE.Mesh(geo, kind === "shuriken" || kind === "axe" ? this.steel : mat));
      if (kind === "arrow") head.add(new THREE.Mesh(this.G.shaft, mat));
      head.scale.setScalar(size * 1.25);
    }
    const start = V(), prev = V();
    let began = false;
    const step = (k, dt, t) => {
      if (!began) { began = true; start.copy(at(a)); prev.copy(start); }
      const q = at(b), kk = o.back ? (k < 0.5 ? k * 2 : 2 - k * 2) : k, from = o.back && k > 0.5 ? at(a) : start;
      const p = from.clone().lerp(q, kk);
      p.y += (o.arc || 0) * Math.sin(kk * Math.PI);
      if (head) {
        head.position.copy(p);
        if (p.distanceToSquared(prev) > 1e-6) head.lookAt(p.clone().add(p.clone().sub(prev)));
        if (["shuriken", "axe", "spin", "card"].includes(kind)) head.rotateY((t.max - t.life) * 26);
      } else {
        this.part({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, life: 0.05, size: 0.62 * size, color, power: 2.6 });
      }
      const w = kind === "arrow" || kind === "bullet" ? 0.1 : 0.2 * size;
      if (o.trail !== false) this.seg(prev, p, o.trailColor || color, w, 0.2, { power: 1.6, alpha: 0.8 });
      if (kind === "rocket" || o.smoke) this.part({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0.3, vz: 0, life: 0.5, size: 0.3, grow: 1.6, color: 0x9a8f88, type: 2, add: 0, alpha: 0.5, power: 1 });
      if (kind === "orb" && Math.random() < dt * 50 * this.quality) this.part({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 1.2, vz: (Math.random() - 0.5) * 1.2, life: 0.4, size: 0.18 * size, color, power: 2.2 });
      prev.copy(p);
    };
    const t = head ? this.add3d(head, life, step, o.delay) : this.task(life, step, o.delay);
    if (o.hit) t.end = () => o.hit(at(b));
    return t;
  }
  meteor(p, color, o = {}) {
    const size = o.size || 0.5, h = o.h || 11, from = V((o.dx ?? 3.4), h, o.dz ?? -2.5), life = o.life || 0.55;
    const g = new THREE.Group(), core = new THREE.Mesh(o.ball ? this.G.sphere : this.G.rock, new THREE.MeshStandardMaterial({ color: 0x3a2a24, emissive: col(color), emissiveIntensity: 1.6, flatShading: true, roughness: 0.8 }));
    core.scale.setScalar(size);
    g.add(core);
    const pos = V();
    this.decal(p, o.r || 1.6, color, life + (o.delay || 0), 3, (k, dt, t, m, u) => { m.scale.setScalar((o.r || 1.6) * (1.25 - k * 0.25)); u.alpha.value = 0.25 + k * 0.8; });
    const t = this.add3d(g, life, (k, dt) => {
      const q = at(p), kk = k * k;
      pos.set(q.x + from.x * (1 - kk), 0.3 + from.y * (1 - kk), q.z + from.z * (1 - kk));
      g.position.copy(pos);
      core.rotation.x += dt * 8; core.rotation.y += dt * 5;
      for (let i = 0; i < 2; i++) this.part({ x: pos.x + (Math.random() - 0.5) * size, y: pos.y + (Math.random() - 0.5) * size, z: pos.z + (Math.random() - 0.5) * size, vx: from.x * 0.3, vy: 2.5, vz: from.z * 0.3, life: 0.42, size: size * 1.9, color, power: 1.8, shrink: 0.9 });
    }, o.delay);
    t.end = () => { this.explode(at(p), color, o.r || 1.6, o.shake ?? 5); o.hit?.(); };
  }
  explode(p, color, r = 1.6, shake = 4) {
    const q = V(p.x, 0.5, p.z);
    this.flash(q, color, r * 2.6, 0.3);
    this.flash(q, 0xffffff, r * 0.8, 0.12);
    this.ring(p, r * 1.35, color, 0.55);
    this.burst(q, color, 20, { speed: r * 3.4, up: 2.2, g: 9, life: 0.75, size: 0.3 });
    this.burst(q, 0xffffff, 9, { speed: r * 5, life: 0.35, streak: 0.07, size: 0.1 });
    this.smoke(q, 0x3a3230, 6, { size: r * 0.7 });
    this.scorch(p, r * 0.8);
    this.stage.light(V(p.x, 1.4, p.z), color, 34, 0.35, 10);
    if (shake) this.stage.shake(shake, 0.3);
  }
  pillar(p, color, life = 0.8, h = 6, w = 0.9, o = {}) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      ...PREMUL, uniforms: { color: { value: col(color).clone() }, a: { value: 0 }, t: { value: 0 } }, vertexShader: FLAT_VS,
      fragmentShader: `uniform vec3 color; uniform float a,t; varying vec2 vUv; void main(){ float s=.6+.4*sin(vUv.x*50.+t*4.)*sin(vUv.x*23.-t*7.+vUv.y*5.); float y=clamp(1.-vUv.y,0.,1.); float f=pow(y,1.6)*a*s; gl_FragColor=vec4(mix(color,vec3(1.3),pow(y,8.))*f*.95,f*.3);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    g.userData.own = true;
    const u = g.material.uniforms;
    this.add3d(g, life, (k, dt) => {
      const q = at(p), grow = Math.min(1, k * 7);
      g.position.set(q.x, 0.05, q.z);
      g.scale.set(w * grow * (1 - k * 0.4), h * grow, w * grow * (1 - k * 0.4));
      u.a.value = k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6; u.t.value += dt;
      if (Math.random() < dt * 40 * this.quality) { const a = Math.random() * 6.28; this.part({ x: q.x + Math.cos(a) * w * 0.8, y: 0.1, z: q.z + Math.sin(a) * w * 0.8, vx: 0, vy: 5, vz: 0, life: 0.6, size: 0.14, color, power: 2.6, streak: 0.06 }); }
    }, o.delay);
    this.after(o.delay || 0, () => { const q = at(p); this.ring(q, w * 2, color, 0.6); this.stage.light(V(q.x, 1.5, q.z), color, 34, life); });
  }
  orbit(u, color, life, o = {}) {
    const n = o.count || 3, r = o.r || 1, blade = o.kind === "blade", g = new THREE.Group();
    if (blade) for (let i = 0; i < n; i++) { const m = new THREE.Mesh(this.G.blade, this.steel), h = new THREE.Group(); m.scale.setScalar(r * 0.85); m.position.z = r * 0.2; h.rotation.y = (i / n) * 6.283; h.add(m); g.add(h); }
    this.add3d(g, life, (k, dt, t) => {
      if (u.alive === false) { t.stop = true; return; }
      const p = this.P(u, o.height ?? 0.7), a = (t.max - t.life) * (o.speed || 7);
      g.position.copy(p); g.rotation.y = a;
      for (let i = 0; i < n; i++) {
        const b = a + (i / n) * 6.283, x = p.x + Math.sin(b) * r, z = p.z + Math.cos(b) * r;
        if (blade) this.seg(V(x, p.y, z), V(p.x + Math.sin(b - 0.5) * r, p.y, p.z + Math.cos(b - 0.5) * r), color, 0.3, 0.13, { power: 1.6 });
        else this.part({ x, y: p.y + Math.sin(a * 2 + i) * 0.08, z, vx: 0, vy: 0, vz: 0, life: 0.13, size: o.size || 0.34, color, power: 2.4 });
      }
    });
  }
  tether(a, b, color, life, o = {}) {
    this.task(life, (k, dt, t) => {
      if (a.alive === false || b.alive === false) { t.stop = true; return; }
      const p = this.P(a), q = this.P(b), mid = p.clone().lerp(q, 0.5).setY(p.y + Math.sin((t.max - t.life) * 6) * 0.25 - 0.1);
      let last = p;
      for (let i = 1; i <= 6; i++) {
        const f = i / 6, n = p.clone().multiplyScalar((1 - f) ** 2).addScaledVector(mid, 2 * f * (1 - f)).addScaledVector(q, f * f);
        this.seg(last, n, color, o.width || 0.16, 0.04, { power: 2 });
        last = n;
      }
      if (Math.random() < dt * 24) this.part({ x: q.x, y: q.y, z: q.z, vx: 0, vy: 1, vz: 0, life: 0.4, size: 0.24, color, power: 2.4 });
    });
  }
  bubble(u, color, life, o = {}) {
    const m = new THREE.Mesh(this.G.sphere, BUBBLE_MAT(color, o.power)), un = m.material.uniforms, r = o.r || 0.95;
    this.add3d(m, life, (k, dt, t) => {
      if (u.alive === false) { t.stop = true; return; }
      const s = r * Math.min(1, (t.max - t.life) * 7 + 0.3);
      m.position.copy(this.P(u, 0.85)); m.scale.set(s, s * 1.15, s);
      un.alpha.value = Math.min(1, t.life * 3); un.t.value += dt;
    });
  }
  // A crescent sweep. yaw faces the target; tilt 0 = flat ground sweep.
  slash(p, color, o = {}) {
    const m = new THREE.Mesh(this.G.plane, ARC_MAT(color)), r = o.r || 1.1, u = m.material.uniforms;
    u.sweep.value = o.sweep || 2.6;
    m.rotation.order = "YXZ";
    m.rotation.set(-Math.PI / 2 + (o.tilt ?? 0.5), o.yaw ?? 0, (o.roll ?? 0) + 3.14 / 2 - u.sweep.value / 2);
    m.position.set(p.x, p.y, p.z); m.scale.setScalar(r);
    this.add3d(m, o.life || 0.26, (k) => { u.k.value = k; if (o.follow) m.position.copy(this.P(o.follow, p.y)); }, o.delay);
  }
  slashes(p, color, n = 3, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = (o.angle ?? 0.7) + (i - (n - 1) / 2) * (o.gap ?? 0.25), len = o.len || 0.95, off = (i - (n - 1) / 2) * 0.28;
      const d = V(Math.cos(a) * len, Math.sin(a) * len, 0), c = V(p.x + off, p.y, p.z + 0.2);
      this.after((o.delay || 0) + i * 0.05, () => { this.seg(c.clone().sub(d), c.clone().add(d), color, 0.42, 0.26, { power: 2.4 }); this.burst(c, color, 4, { speed: 4, life: 0.25, streak: 0.05, size: 0.1 }); });
    }
  }
  cone(a, b, color, life, o = {}) {
    this.task(life, (k, dt) => {
      const p = at(a), q = at(b), yaw = Math.atan2(q.x - p.x, q.z - p.z), len = o.len || Math.hypot(q.x - p.x, q.z - p.z) + 1;
      for (let i = 0, n = Math.ceil(dt * (o.rate || 90) * this.quality); i < n; i++) {
        const s = yaw + (Math.random() - 0.5) * (o.spread || 0.6), v = len / 0.32;
        this.part({ x: p.x, y: p.y, z: p.z, vx: Math.sin(s) * v, vy: (Math.random() - 0.4) * 0.8, vz: Math.cos(s) * v, life: 0.32, size: o.bullets ? 0.13 : 0.55, color, power: 2.2, streak: o.bullets ? 0.06 : 0, grow: o.bullets ? 0 : 0.8 });
      }
      if (Math.random() < dt * 10) this.stage.light(p, color, 22, 0.12);
    });
  }
  dash(from, to, color, o = {}) {
    const a = this.P(from.isVector3 ? from : { x: from.x, y: from.y }), w = View.world(to.x, to.y), b = V(w.x, 0.9, w.z);
    this.seg(a, b, color, o.width || 0.9, 0.32, { power: 1.5 });
    for (let i = 0, n = this.n(12); i < n; i++) { const p = a.clone().lerp(b, i / n); this.part({ x: p.x, y: p.y + (Math.random() - 0.5), z: p.z, vx: 0, vy: 0.4, vz: 0, life: 0.5, size: 0.55, color, power: 1.3 }); }
  }
  // Spikes of ice / stone / void erupting from the ground.
  spikes(p, r, color, o = {}) {
    const g = new THREE.Group(), n = o.n || 9, mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: o.glow ?? 0.4, roughness: 0.15, transparent: true, opacity: 0.92, flatShading: true });
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, d = r * Math.sqrt((i + 0.3) / n), m = new THREE.Mesh(this.G.cone, mat), h = (o.h || 1.5) * (0.6 + Math.random() * 0.7) * (1.15 - (d / r) * 0.45);
      m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); m.scale.set(0.2 + Math.random() * 0.12, h, 0.2 + Math.random() * 0.12); m.rotation.set(Math.sin(a) * 0.35 * (d / r), 0, -Math.cos(a) * 0.35 * (d / r)); m.castShadow = true;
      g.add(m);
    }
    g.renderOrder = 10;
    const life = o.life || 0.9;
    this.add3d(g, life, (k, dt, t) => { const q = at(p); g.position.set(q.x, 0, q.z); g.scale.y = Math.min(1, (t.max - t.life) * 9) * Math.min(1, t.life * 4); }, o.delay);
    this.after(o.delay || 0, () => { const q = at(p); this.burst(V(q.x, 0.4, q.z), color, 14, { speed: 4, up: 2, g: 9, size: 0.18 }); });
  }
  tornado(a, b, color, o = {}) {
    const p = at(a).setY(0), q = at(b).setY(0), size = o.size || 0.7;
    this.task(o.life || 0.7, (k, dt, t) => {
      const c = p.clone().lerp(q, k), s = (t.max - t.life) * 22;
      for (let i = 0; i < 14 * this.quality; i++) { const h = i / 14, r = size * (0.25 + h), an = s + i * 1.7; this.part({ x: c.x + Math.cos(an) * r, y: h * size * 3.2, z: c.z + Math.sin(an) * r, vx: -Math.sin(an) * 7 * r, vy: 1, vz: Math.cos(an) * 7 * r, life: 0.2, size: 0.17, color, power: 1.8, streak: 0.07 }); }
    });
  }
  // Falling coins / confetti fountain.
  fountain(p, list, n = 40, o = {}) {
    for (let i = 0; i < this.n(n); i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * (o.speed || 3); this.part({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * v, vy: 5 + Math.random() * 4, vz: Math.sin(a) * v, g: 10, life: 1.6, size: 0.2, color: list[i % list.length], type: o.type ?? 4, add: 0, power: 1.4, spin: 8, floor: 0.05 }); }
  }
}

// ---------- per-hero recipes ----------
const engine = () => Game.engine;
const facing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const RECIPES = {
  Garen(F, e, u, c) { F.orbit(u, c, 4, { count: 2, kind: "blade", r: 1.5, speed: 13 }); F.rune(F.live(u), 2, c, 4, { spin: 5, sparks: c }); },
  Mordekaiser(F, e, u, c) { const a = F.P(u), b = F.P(e.target); F.beam(a, b.clone().lerp(a, -0.6), c, 0.5, 0.35); F.spikes(b, 0.9, 0x4a8a50, { n: 7, h: 1.7 }); F.explode(b, c, 1.1, 3); },
  Fiora(F, e, u, c) {
    if (e.stage === "impact") { const p = F.P(e.target); F.slashes(p, c, 2, { gap: 1.6, len: 1.3 }); F.burst(p, 0xffffff, 16, { speed: 7, streak: 0.06, size: 0.12 }); F.stage.shake(3); }
    else { F.bubble(u, c, 1.5, { r: 0.85 }); F.rune(F.live(u), 1, c, 1.5, { spin: 4 }); }
  },
  Nidalee(F, e, u, c) { F.burst(F.P(u), c, 24, { speed: 3, up: 1.5, type: 4, add: 0, size: 0.26, spin: 5 }); F.rune(F.live(u), 1.1, c, 6, { sparks: 0xbfffbf, pulse: 3 }); },
  Tristana(F, e, u, c) {
    if (e.stage === "impact") { if (e.target) F.explode(F.P(e.target), c, 1.7, 5); }
    else { F.shot(F.P(u, 1.1), F.live(e.target), c, 0.4, { arc: 1.6, size: 1.2 }); F.orbit(e.target, 0xff5a2a, 4, { count: 1, r: 0.15, speed: 3, height: 2.1, size: 0.6 }); }
  },
  Darius(F, e, u, c) { const p = F.P(u, 0.7); F.slash(p, c, { r: 2.3, sweep: 6.1, tilt: 0.05, life: 0.4 }); F.burst(p, 0xb01a1a, 20, { speed: 6, g: 8, up: 1 }); F.ring(p, 2.2, c, 0.5); F.stage.shake(3); },
  Khazix(F, e, u, c) { const p = F.P(e.target); F.slashes(p, c, 3); F.burst(p, 0x7a30d0, 12, { speed: 5, streak: 0.05, size: 0.14 }); },
  Elise(F, e, u, c) { const p = F.P(u); F.smoke(p, 0x3a1a4a, 14); F.ring(p, 1.6, c, 0.6); F.rune(p, 1.6, c, 1.2, { spin: -2 }); },
  Camile(F, e, u, c) { F.dash(e.from, u, c); const p = F.P(e.target); F.rune(p, 1.5, c, 1.6, { spin: 3, pulse: 12 }); F.slash(p, c, { r: 1.5, tilt: 1.1, yaw: facing(F.P(u), p) }); },
  Nami(F, e, u, c) { F.shot(F.P(u), F.P(e.target), c, 0.55, { arc: 1.8, size: 1.7, hit: (q) => { F.burst(q, c, 22, { speed: 4, up: 3, g: 9 }); F.ring(q, 1.3, c); F.bubble(e.target, c, 0.8); } }); },
  Varus(F, e, u, c) { const a = F.P(u); F.flash(a, c, 1.6, 1.1); F.rune(F.live(u), 0.9, c, 1.2, { spin: 6 }); F.beam(F.live(u), F.P(e.far || e.target), c, 0.55, 0.5, { delay: 1.1, sparks: c }); F.after(1.1, () => F.stage.shake(4, 0.25)); },
  Ahri(F, e, u, c) { if (e.stage === "impact") return; F.shot(F.live(u), F.P(e.far || e.target), c, 1, { back: true, size: 1.5, trailColor: 0xffd1f0 }); },
  Lulu(F, e, u, c) { const p = F.P(u); F.burst(p, c, 24, { speed: 3, up: 2, type: 3, size: 0.35, spin: 4 }); F.ring(p, 2.2, 0x9fffbf, 0.6); for (const a of (engine()?.allies(u) || []).slice(0, 3)) F.bubble(a, c, 1.2); },
  Zed(F, e, u, c) { const a = F.P(u), y = facing(a, F.P(e.target)); for (const s of [-0.28, 0, 0.28]) F.shot(a, V(a.x + Math.sin(y + s) * 7, 0.9, a.z + Math.cos(y + s) * 7), c, 0.42, { kind: "shuriken", size: 1.4 }); F.smoke(a, 0x1a1014, 7); },
  Lissandra(F, e, u, c) { const p = F.P(u.hp / u.maxHp < 0.5 ? u : e.target); F.spikes(p, 1.3, c, { n: 11, h: 2, life: 1.5 }); F.rune(p, 1.7, c, 1.5, { snow: 0xe8fbff }); F.stage.light(p, c, 30, 0.8); },
  Braum(F, e, u, c) {
    const yaw = facing(F.P(u), F.P(e.target)), m = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.9, 20, 1, true, -0.75, 1.5), BUBBLE_MAT(c, 1.6)); m.material.side = THREE.DoubleSide; m.userData.own = true;
    F.add3d(m, 4, (k, dt, t) => { if (!u.alive) { t.stop = true; return; } m.position.copy(F.P(u, 0.95)); m.rotation.y = yaw; m.material.uniforms.t.value += dt; m.material.uniforms.alpha.value = Math.min(1, t.life * 3, (t.max - t.life) * 6) * 1.8; });
  },
  Shen(F, e, u, c) { F.rune(F.live(u), 2.3, c, 3, { sparks: c, pulse: 4 }); for (let i = 0; i < 5; i++) { const a = i * 1.256, p = F.P(u, 0); F.pillar(V(p.x + Math.cos(a) * 2, 0, p.z + Math.sin(a) * 2), c, 0.9, 2.4, 0.1, { delay: i * 0.05 }); } },
  Pyke(F, e, u, c) { F.dash(e.from, u, c, { width: 1.1 }); const p = F.P(u); F.ring(p, 2, c, 0.6); F.slashes(p, c, 2, { gap: 1.5, len: 1.7 }); F.burst(p, 0xbffff0, 20, { speed: 4, up: 3, g: 11 }); F.stage.shake(4); },
  Vi(F, e, u, c) { F.dash(e.from, u, c, { width: 1.3 }); F.explode(F.P(u), c, 1.6, 6); },
  Blitzcrank(F, e, u, c) { const t = e.far || e.target; F.tether(u, t, c, 0.55, { width: 0.28 }); F.bolt(F.live(u), F.live(t), 0xfff6a0, 0.3, { width: 0.3 }); F.burst(F.P(t), c, 16, { speed: 5, streak: 0.06, size: 0.12 }); },
  TwistedFate(F, e, u, c0) {
    const c = [0xffd24a, 0xff4a4a, 0x4aa8ff][e.card ?? 0];
    F.shot(F.P(u, 1.1), F.live(e.target), c, 0.35, { kind: "card", size: 1.5, hit: (q) => { if (e.card === 1) F.explode(q, c, 1.5, 3); else if (e.card === 2) F.ring(F.P(u), 3, c, 0.7); else F.burst(q, c, 18, { speed: 5, type: 3, size: 0.32 }); } });
  },
  Jayce(F, e, u, c) { const p = F.P(e.target); F.bolt(V(p.x, 7, p.z), p, 0xbff0ff, 0.35, { width: 0.4 }); F.explode(p, c, 1.2, 5); },
  Lux(F, e, u, c) { for (const a of engine()?.allies(u) || []) F.bubble(a, c, 3); F.shot(F.live(u, 1), F.P(e.target), c, 0.9, { back: true, kind: "spin", size: 1.3 }); F.burst(F.P(u, 1.2), 0xffffff, 20, { speed: 6, streak: 0.06, size: 0.1 }); },
  Kogmaw(F, e, u, c) { F.rune(F.live(u), 1, c, 3, { sparks: c, pulse: 14, soft: 1 }); F.burst(F.P(u), c, 16, { speed: 3, g: 8, up: 2 }); },
  Poppy(F, e, u, c) { const a = F.P(u, 0.4), b = F.P(e.target, 0.4); F.beam(a, b, c, 0.6, 0.35); F.explode(b, c, 1.4, 5); },
  Aatrox(F, e, u, c) { const a = F.P(u), p = F.P(e.target); F.slash(p.clone().setY(1.1), c, { r: 2.1, tilt: 1.15, yaw: facing(a, p), life: 0.34 }); F.after(0.12, () => { F.explode(p, 0xc01828, 1.7, 7); F.spikes(p, 1.2, 0x7a0a18, { n: 7, h: 1.1 }); }); },
  Katarina(F, e, u, c) { F.orbit(u, c, 2.5, { count: 6, kind: "blade", r: 2.4, speed: 12 }); F.rune(F.live(u), 3.1, c, 2.5, { spin: 7, soft: 1, pulse: 14, alpha: 0.7 }); },
  Ashe(F, e, u, c) { const a = F.P(u, 1), y = facing(a, F.P(e.target)); for (let i = -3; i <= 3; i++) F.shot(a, V(a.x + Math.sin(y + i * 0.13) * 7, 0.8, a.z + Math.cos(y + i * 0.13) * 7), c, 0.42, { kind: "arrow", size: 1.2 }); F.rune(F.live(u), 0.9, c, 5, { snow: 0xffffff, alpha: 0.8 }); },
  Kennen(F, e, u, c) {
    F.rune(F.live(u), 3.3, c, 3, { spin: 4, pulse: 9, alpha: 0.9 });
    for (let i = 0; i < 9; i++) F.after(i * 0.33, () => { if (!u.alive) return; const l = engine()?.enemies(u).filter((o) => Hex.distance(o, u) <= 2) || [], o = l[(Math.random() * l.length) | 0], q = o ? F.P(o) : F.P(u).add(V((Math.random() - 0.5) * 5, 0, (Math.random() - 0.5) * 5)); F.bolt(V(q.x, 6.5, q.z), q.setY(0.1), 0xd8ccff, 0.25, { width: 0.26 }); F.ring(q, 0.8, c, 0.3); });
  },
  Rengar(F, e, u, c) { F.dash(e.from, u, c); F.slashes(F.P(e.target), c, 3, { len: 1.3 }); F.stage.shake(3); },
  Morgana(F, e, u, c) {
    if (e.stage === "impact") { const p = F.P(e.target); F.explode(p, c, 0.9, 2); return; }
    for (const t of e.targets || []) F.tether(u, t, c, 3, { width: 0.2 }); F.rune(F.live(u), 3, 0x7a3ac8, 3, { pulse: 3, spin: -1 });
  },
  Volibear(F, e, u, c) { const p = F.P(u); F.bolt(V(p.x, 8, p.z), p, 0xe0f6ff, 0.4, { width: 0.5 }); F.orbit(u, c, 6, { count: 3, r: 0.85, speed: 6, height: 1.3, size: 0.3 }); F.ring(p, 1.8, c); F.stage.shake(3); },
  Evelynn(F, e, u, c) { const a = F.P(e.from), b = F.P(e.target); F.smoke(a, 0x3a1a3a, 12); F.slash(b.clone().setY(0.8), c, { r: 2, sweep: 3.6, yaw: facing(a, b), tilt: 0.3 }); F.slashes(b, c, 4, { len: 1.1 }); },
  Veigar(F, e, u, c) { F.meteor(F.P(e.target), c, { size: 0.65, r: 1.4, life: 0.45, dx: 0, dz: -1, ball: 1 }); },
  Gangplank(F, e, u, c) { const p = F.P(e.center || e.target); for (let i = 0; i < 6; i++) F.meteor(p.clone().add(V((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4)), c, { delay: i * 0.12, size: 0.3, r: 1.2, shake: 3, dx: 0.5, dz: 1, ball: 1 }); },
  Shyvana(F, e, u, c) { const p = F.P(u); F.explode(p, c, 2, 6); F.pillar(p, 0xff8a2a, 0.9, 5, 1); F.burst(p, 0xffdd66, 26, { speed: 6, up: 4, g: 7 }); },
  Sejuani(F, e, u, c) { const p = F.P(e.center || e.target); if (e.stage === "impact") { F.spikes(p, 2.8, c, { n: 22, h: 1.9, life: 1.2 }); F.explode(p, c, 2.4, 7); } else { F.rune(p, 2.9, c, 1, { snow: 0xffffff, spin: 3 }); F.shot(F.P(u), p.clone().setY(0.3), c, 0.8, { arc: 1.4, size: 1.6 }); } },
  Leona(F, e, u, c) { const p = F.P(e.center || e.target); F.pillar(p, c, 1.1, 10, 1.5); F.rune(p, 1.9, 0xffe07a, 1.2, { spin: 2 }); F.after(0.1, () => F.explode(p, 0xffe48a, 1.9, 6)); },
  Akali(F, e, u, c) { const a = F.P(u), y = facing(a, F.P(e.target)); F.smoke(a, 0x7a9a90, 12); for (let i = -2; i <= 2; i++) F.shot(a, V(a.x + Math.sin(y + i * 0.13) * 5, 0.7, a.z + Math.cos(y + i * 0.13) * 5), c, 0.26, { kind: "arrow", size: 0.8 }); },
  Chogath(F, e, u, c) { const p = F.P(e.center || e.target); F.rune(p, 2.7, c, 0.7, { spin: -4, soft: 1 }); F.spikes(p, 2.6, 0x8a3ad8, { n: 24, h: 2, life: 1, delay: 0.55 }); F.after(0.55, () => { F.ring(p, 3, c); F.stage.shake(7, 0.35); }); },
  AurelionSol(F, e, u, c) { const a = F.P(u, 1.1), b = F.P(e.far || e.target); F.beam(F.live(u, 1.1), b, c, 1.2, 0.8, { sparks: 0xffe9a0 }); F.burst(a, 0xffe9a0, 24, { dir: V().subVectors(b, a), spread: 0.5, speed: 12, type: 3, size: 0.34, life: 0.8 }); F.stage.shake(5, 0.5); },
  Brand(F, e, u, c) { F.flash(F.P(u, 1), c, 2); F.burst(F.P(u, 1), c, 16, { speed: 3, up: 3 }); },
  Draven(F, e, u, c) { F.orbit(u, c, 8, { count: Math.min(2, u.stacks?.axes || 1), r: 0.55, speed: 10, height: 1.9, size: 0.34 }); },
  Kindred(F, e, u, c) { F.rune(F.live(u), 3.4, c, 2.5, { spin: 0.5, pulse: 2, sparks: 0xffffff }); F.pillar(F.live(u, 0), c, 2.4, 1.2, 3); },
  Gnar(F, e, u, c) { const p = F.P(u); F.dash(e.from, u, c, { width: 1.6 }); F.explode(p, c, 2.7, 9); F.spikes(p, 2.4, 0x8a6a48, { n: 14, h: 0.9, glow: 0.05 }); },
  Wukong(F, e, u, c) { F.orbit(u, c, 3, { count: 2, kind: "blade", r: 1.8, speed: 16 }); F.rune(F.live(u), 2, c, 3, { spin: 14, soft: 1 }); },
  Kayle(F, e, u, c) { for (const a of (engine()?.allies(u) || []).filter((a) => engine().has(a, "immune"))) { F.pillar(F.P(a), c, 1.2, 8, 0.8); F.bubble(a, c, 2.5, { power: 1.5 }); for (let i = 0; i < 4; i++) { const p = F.P(a), s = i * 1.57; F.shot(V(p.x + Math.cos(s) * 1.4, 6, p.z + Math.sin(s) * 1.4), V(p.x + Math.cos(s) * 1.1, 0.4, p.z + Math.sin(s) * 1.1), c, 0.3, { kind: "arrow", size: 1.7, delay: i * 0.05 }); } } },
  Karthus(F, e, u, c) { if (e.stage === "impact") { for (const t of e.targets || []) { const p = F.P(t); F.pillar(p, c, 1, 8, 0.8); F.burst(p, c, 10, { speed: 3, up: 2 }); } F.stage.shake(5); return; } F.rune(F.live(u), 1.6, c, 3, { spin: 3, sparks: c }); F.orbit(u, c, 3, { count: 4, r: 1.2, speed: 3, height: 0.9, size: 0.28 }); },
  Anivia(F, e, u, c) { F.rune(F.P(e.center || e.target), 3.3, c, 6, { snow: 0xffffff, spin: 0.7, pulse: 2 }); },
  Yasuo(F, e, u, c) { const big = (u.casts || 0) % 3 === 0; F.tornado(F.P(u), F.P(e.far || e.target), c, { size: big ? 1.3 : 0.7, life: big ? 0.8 : 0.5 }); F.slash(F.P(u), c, { r: 1.5, tilt: 0.3 }); if (big) F.stage.shake(3); },
  Swain(F, e, u, c) { if (e.stage === "impact") { F.explode(F.P(u), c, 3, 8); return; } F.orbit(u, 0xc02a3a, 6, { count: 5, r: 1.8, speed: 3, height: 1.1, size: 0.4 }); F.rune(F.live(u), 3.2, c, 6, { spin: -1, pulse: 4, sparks: c, alpha: 0.9 }); },
  MissFortune(F, e, u, c) { F.cone(F.live(u, 1), F.live(e.far || e.target), c, 3, { spread: 0.7, bullets: true, len: 11, rate: 130 }); },
  Pantheon(F, e, u, c) { if (e.stage === "impact") { const p = F.P(e.center); F.meteor(p, c, { life: 0.22, h: 13, dx: 5, r: 2.4, size: 0.7, shake: 10 }); F.pillar(p, 0xff9a3a, 0.9, 5, 1.9, { delay: 0.2 }); return; } F.pillar(F.P(u), c, 0.8, 12, 0.7); F.burst(F.P(u), c, 20, { up: 8, speed: 2 }); },
  Kaisa(F, e, u, c) { F.dash(e.from, u, c); const l = engine()?.enemies(u) || []; for (let i = 0; i < 8; i++) { const t = l[i % Math.max(1, l.length)]; if (t) F.shot(F.P(u, 1.3), F.live(t), c, 0.5, { arc: 1.4 + i * 0.25, size: 0.6, delay: i * 0.05 }); } F.bubble(u, c, 3); },
  Annie(F, e, u, c) { const p = F.P(e.target); F.explode(p, c, 1.8, 5); F.pillar(p, 0xff6a2a, 0.7, 4, 1); F.bubble(u, 0xffb04a, 3); },
  Jinx(F, e, u, c) { F.shot(F.P(u, 1.1), F.live(e.target), c, 0.55, { kind: "rocket", arc: 2.4, size: 1.6, hit: (q) => F.explode(q, 0xff8a3a, 2, 7) }); },
  Vayne(F, e, u, c) { if (e.stage !== "proc") return; const p = F.P(e.target); F.ring(p, 1, 0xe8f0ff, 0.35); F.burst(p, 0xffffff, 14, { speed: 6, streak: 0.06, size: 0.12 }); F.flash(p, 0xcfdcff, 1.6, 0.2); },
  TahmKench(F, e, u, c) { F.ring(F.P(u), 1.4, c); },
};
