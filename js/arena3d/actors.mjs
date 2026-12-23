// Champions, monsters and little legends placed in the shared arena scene.
import { THREE } from "./stage.mjs";
import { GLTFLoader } from "../../tmp/3d/node_modules/three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "../../tmp/3d/node_modules/three/examples/jsm/utils/SkeletonUtils.js";
import manifest from "../../assets/models/manifest.json";
import hashes from "../../assets/models/hashes.json";
import { createModelStore } from "../model-cache.js";
import { MONSTERS, LEGENDS } from "./creatures.mjs";

export const modelStore = createModelStore(hashes);
export { manifest };
const loader = new GLTFLoader();
const cache = new Map(), queue = [], pool = new Map(), measures = new Map();
let active = 0;

// ---------- assets ----------
export function assetFor(config) {
  let r = cache.get(config.path);
  if (!r) {
    r = { status: "queued", config, used: 0 };
    r.promise = new Promise((done) => (r.resolve = done));
    cache.set(config.path, r);
    queue.push(r);
    pump();
  }
  r.used = performance.now();
  return r;
}
function pump() {
  while (active < 4 && queue.length) {
    const r = queue.shift();
    active++;
    r.status = "loading";
    modelStore.read(r.config.path).then((bytes) => loader.parseAsync(bytes, new URL(".", location.href).href)).then((asset) => {
      asset.scene.traverse((o) => {
        if (!o.isMesh) return;
        if (o.material?.userData?.visible === false) o.visible = false;
        o.frustumCulled = false;
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        if (o.material.map) { o.material.map.anisotropy = 4; }
      });
      r.asset = asset;
      r.status = "ready";
      r.resolve(true);
      active--;
      pump();
    }).catch((error) => {
      r.status = "error";
      r.resolve(false);
      active--;
      pump();
      console.warn("3D asset unavailable; retaining portrait:", r.config.path, error);
    });
  }
}
export function evict(actors) {
  const used = new Set();
  for (const a of actors) for (const c of [a.config, a.config?.form, a.config?.companion]) if (c) used.add(c.path);
  const idle = [...cache.values()].filter((r) => r.status === "ready" && !r.pins && !used.has(r.config.path)).sort((a, b) => b.used - a.used);
  for (const r of idle.slice(16)) {
    r.asset.scene.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); } });
    for (const p of pool.get(r.config.path) || []) p.mixer.uncacheRoot(p.root);
    pool.delete(r.config.path);
    cache.delete(r.config.path);
  }
}

// ---------- champion material ----------
const HEAD = `uniform float uFlash,uDissolve,uRim; uniform vec3 uTint,uRimColor,uEdge; varying vec3 vWp;
  float hh(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
  float nn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;
export function makeUniforms(side) {
  return { uFlash: { value: 0 }, uDissolve: { value: 0 }, uRim: { value: 0.55 }, uTint: { value: new THREE.Color(1, 1, 1) }, uRimColor: { value: new THREE.Color(side ? 0xff9a88 : 0x9ad8ff) }, uEdge: { value: new THREE.Color(side ? 0xff6a3a : 0x5ad8ff) } };
}
function litMaterial(src, uniforms) {
  const blend = src.transparent && src.alphaTest === 0;
  const m = new THREE.MeshStandardMaterial({
    map: src.map, color: src.color, vertexColors: src.vertexColors, side: src.side, transparent: src.transparent, alphaTest: src.alphaTest || (blend ? 0.02 : 0), depthWrite: src.depthWrite,
    roughness: 0.72, metalness: 0.05, emissive: 0xffffff, emissiveMap: src.map, emissiveIntensity: src.map ? 0.34 : 0,
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <project_vertex>", "#include <project_vertex>\n vWp=(modelMatrix*vec4(transformed,1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + HEAD)
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n float dis=0.; if(uDissolve>0.){ float dn=nn(vWp*5.)*.75+nn(vWp*13.)*.25; if(dn<uDissolve) discard; dis=smoothstep(uDissolve+.12,uDissolve,dn); }")
      .replace("#include <opaque_fragment>", " float rim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.6); outgoingLight*=uTint; outgoingLight+=uRimColor*rim*uRim; outgoingLight=mix(outgoingLight,vec3(1.5),uFlash*.75); outgoingLight+=uEdge*dis*3.;\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "champion";
  return m;
}
// Height and footprint of the visible, posed body. Percentiles ignore the few
// stray helper vertices some rigs keep metres away from the character.
function measure(root, path) {
  if (measures.has(path)) return measures.get(path);
  root.updateMatrixWorld(true);
  const xs = [], ys = [], zs = [], v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const n = o.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 900));
    for (let i = 0; i < n; i += step) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); if (Number.isFinite(v.x)) { xs.push(v.x); ys.push(v.y); zs.push(v.z); } }
  });
  const pick = (a, f) => a.sort((p, q) => p - q)[Math.min(a.length - 1, Math.floor(a.length * f))] ?? 0;
  const m = { y0: pick(ys, 0.01), y1: pick(ys, 0.985), x0: pick(xs, 0.03), x1: pick(xs, 0.97), z0: pick(zs, 0.03), z1: pick(zs, 0.97) };
  measures.set(path, m);
  return m;
}

// Wing spans that only open while flying are not visible to the idle measure.
const TRIM = { Anivia: 0.68, AurelionSol: 0.9 };
const RING = new THREE.RingGeometry(0.62, 0.74, 40).rotateX(-Math.PI / 2);
const HALO = new THREE.RingGeometry(0.78, 0.84, 6).rotateX(-Math.PI / 2);
const COST = [0x82958e, 0xb8c8c4, 0x4fd8a0, 0x4fb8ff, 0xd07aff, 0xffc84a];

export class Actor {
  constructor(api, el, unit, side) {
    Object.assign(this, { api, el, unit, side, hold: 0, walk: 0, dead: false, scaleY: 1, pop: 0, attackT: 9, castT: 9, clock: Math.random() * 10 });
    this.config = manifest[unit.heroId || (unit.creepId === "spider" ? "spider" : "")];
    this.group = new THREE.Group();
    this.holder = new THREE.Group();
    this.group.add(this.holder);
    this.uniforms = makeUniforms(side);
    this.pos = new THREE.Vector3();
    this.yaw = side ? 0 : Math.PI;
    const t = this.goal();
    this.pos.set(t.x, t.y || 0, t.z);
    this.group.position.copy(this.pos);
    api.scene.add(this.group);
    const cost = HEROES[unit.heroId]?.cost || 0;
    this.ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: new THREE.Color(side ? 0xff5a48 : 0x58c8ff).multiplyScalar(1.25), transparent: true, opacity: 0.6, depthWrite: false }));
    this.ring.position.y = 0.1;
    this.ring.renderOrder = 5;
    this.group.add(this.ring);
    if ((unit.star || 1) > 1 && unit.heroId) {
      const three = unit.star === 3;
      this.halo = new THREE.Mesh(HALO, new THREE.MeshBasicMaterial({ color: new THREE.Color(three ? 0xffd040 : 0xd8e8f4).multiplyScalar(three ? 2.2 : 1.1), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
      this.halo.position.y = 0.11;
      this.halo.scale.setScalar(three ? 1.12 : 1);
      this.group.add(this.halo);
    }
    this.cost = COST[cost];
    const builder = !this.config && MONSTERS[unit.creepId];
    if (builder) this.buildCreature(builder());
  }
  buildCreature(c) {
    this.creature = c;
    const s = this.unit.bossScale || { dragon: 1.25, herald: 1.3 }[this.unit.creepId] || 1;
    c.root.scale.multiplyScalar(s);
    this.height = c.height * s;
    this.holder.add(c.root);
    this.ready = true;
    this.ring.scale.setScalar(Math.max(1, this.height / 2));
    this.show();
  }
  show() {
    this.el?.classList.add("has-3d");
    this.el?.style.setProperty("--head", Math.round((this.height + 0.25) * 33 + 6) + "px");
  }
  // Where the piece wants to be right now.
  goal() {
    if (this.drag) return { x: this.drag.x, y: 0.9, z: this.drag.z };
    const s = this.el?.seat, u = this.unit;
    if (!s || s.kind === "combat") return { ...View.world(u.x, u.y), y: 0 };
    if (s.kind === "bench") return { ...View.bench(s.i), y: 0 };
    if (s.kind === "carousel") {
      const a = (s.i / s.n) * 6.283 + this.api.stage.time * 0.22;
      return { x: Math.cos(a) * 5.6, z: Math.sin(a) * 4.2 + 0.3, y: 0, yaw: -a };
    }
    if (s.kind === "stand") return { x: s.x, z: s.z, y: s.y || 0, yaw: s.yaw };
    return { ...View.world(s.x, s.y), y: 0 };
  }
  form() {
    const c = this.config, u = this.unit;
    return u.transformed && c.form && !(u.heroId === "Swain" && u.alive === false) ? c.form : c;
  }
  clips() {
    let clips = this.current.clips;
    const u = this.unit, ranged = u.heroId === "Jayce" ? u.transformed : u.heroId === "Jinx" && (u.stacks?.jinx || 0) >= 2;
    return ranged && this.config.ranged ? { ...clips, ...this.config.ranged } : clips;
  }
  play(name, once = false, scale = 1) {
    if (!name || !this.mixer || (this.clip === name && !once)) return false;
    const clip = THREE.AnimationClip.findByName(this.asset.animations, name);
    if (!clip) return false;
    const next = this.mixer.clipAction(clip);
    if (this.action !== next) this.action?.fadeOut(0.12);
    next.reset().setEffectiveTimeScale(scale).setEffectiveWeight(1);
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.fadeIn(0.12).play();
    this.action = next;
    this.clip = name;
    return true;
  }
  loadModel(config, record) {
    const changing = !!this.root;
    if (this.root) this.releaseModel();
    this.current = config;
    this.asset = record.asset;
    this.assetPath = config.path;
    const pooled = pool.get(config.path)?.pop();
    if (pooled) Object.assign(this, { root: pooled.root, mixer: pooled.mixer, uniforms: pooled.uniforms });
    else {
      this.root = clone(record.asset.scene);
      const uniforms = (this.uniforms = makeUniforms(this.side));
      this.root.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map((m) => litMaterial(m, uniforms)) : litMaterial(o.material, uniforms);
        o.frustumCulled = false;
        o.castShadow = true;
        o.receiveShadow = true;
      });
      this.mixer = new THREE.AnimationMixer(this.root);
    }
    const u = this.uniforms;
    u.uFlash.value = changing ? 1 : 0; u.uDissolve.value = 0; u.uTint.value.setRGB(1, 1, 1);
    u.uRimColor.value.set(this.side ? 0xff9a88 : 0x9ad8ff); u.uEdge.value.set(this.side ? 0xff6a3a : 0x5ad8ff);
    this.clip = "";
    this.action = null;
    this.root.position.set(0, 0, 0); this.root.scale.setScalar(1);
    this.play(this.clips().idle);
    this.action?.stopFading().setEffectiveWeight(1);
    if (!measures.has(config.path) && this.action) this.mixer.update(this.action.getClip().duration * 0.35);
    const m = measure(this.root, config.path);
    const star = 1 + 0.1 * ((this.unit.star || 1) - 1), tall = (config === this.config.form ? 2.3 : config.height || 2) * 1.08 * star * (TRIM[this.unit.heroId] || 1) * (this.unit.anomaly === "titanic" ? 1.25 : 1) * (this.unit.creepId === "spider" ? 0.4 : 1);
    const scale = Math.min(tall / Math.max(0.0001, m.y1 - m.y0), (2.35 * star) / Math.max(m.x1 - m.x0, (m.z1 - m.z0) * 0.75, 0.0001));
    this.root.scale.setScalar(scale);
    this.root.position.y = -Math.min(m.y0, 0) * scale + (config.float || 0) - (m.y0 > 0 && !config.float ? m.y0 * scale * 0.8 : 0);
    this.height = (m.y1 - m.y0) * scale;
    if (this.action && this.unit.alive !== false) this.action.time = Math.random() * this.action.getClip().duration;
    this.holder.add(this.root);
    this.ready = true;
    this.show();
    if (config === this.config.form && config.clips.cast && this.unit.alive !== false && this.play(config.clips.cast, true)) this.hold = Math.min(1, this.action.getClip().duration);
  }
  releaseModel() {
    if (!this.root) return;
    this.mixer.stopAllAction();
    this.holder.remove(this.root);
    const list = pool.get(this.assetPath) || [];
    if (list.length < 10 && cache.get(this.assetPath)?.asset === this.asset) { list.push({ root: this.root, mixer: this.mixer, uniforms: this.uniforms }); pool.set(this.assetPath, list); }
    else this.mixer.uncacheRoot(this.root);
    this.root = this.mixer = null;
  }
  addCompanion() {
    const c = this.config.companion;
    if (!c || this.pet) return;
    const r = assetFor(c);
    if (r.status !== "ready") return;
    const root = clone(r.asset.scene), mixer = new THREE.AnimationMixer(root), uniforms = this.uniforms;
    root.traverse((o) => { if (o.isMesh) { o.material = litMaterial([].concat(o.material)[0], uniforms); o.frustumCulled = false; o.castShadow = true; } });
    const clip = THREE.AnimationClip.findByName(r.asset.animations, c.clips.idle);
    if (clip) mixer.clipAction(clip).play();
    mixer.update(0.1);
    const m = measure(root, c.path), lulu = this.unit.heroId === "Lulu", s = (lulu ? 0.5 : 0.75) / Math.max(0.001, m.y1 - m.y0);
    root.scale.setScalar(s);
    root.position.set(0.75, (lulu ? 1.5 : 0.7) - m.y0 * s, 0);
    this.holder.add(root);
    this.pet = { root, mixer };
  }
  event(e) {
    if (this.dead) return;
    if (e.type === "cast") {
      this.castT = 0; this.pop = 1;
      const clips = this.current && this.clips();
      if (!clips) return;
      let name = clips.cast;
      if (this.config.selfCast && this.unit.hp / this.unit.maxHp < 0.5) name = this.config.selfCast;
      if (this.config.thirdCast && this.unit.casts % 3 === 0) name = this.config.thirdCast;
      if (this.play(name, true)) { this.hold = Math.min(1.5, this.action.getClip().duration); this.lock = "cast"; }
    } else if (e.type === "attack") {
      this.attackT = 0;
      this.attackAim = e.target;
      const channel = Game.engine?.has(this.unit, "channel");
      if (!this.current || channel || (this.lock === "cast" && this.hold > 0)) return;
      const clips = this.clips(), name = this.unit.attacks % 2 ? clips.attack : clips.attack2;
      if (this.play(name, true)) {
        const d = this.action.getClip().duration, gap = 1 / Math.max(0.2, this.unit.as * (1 + (this.unit.asBonus || 0)));
        this.hold = Math.min(d, gap * 0.9);
        this.action.setEffectiveTimeScale(d / Math.max(0.12, this.hold));
        this.lock = "attack";
        this.follow = this.current === this.config ? this.config.attackFollow?.[name] : null;
      }
    } else if (e.type === "damage") {
      // Rapid ticks must not bleach the model: only solid hits flash, spaced out.
      if (e.amount < this.unit.maxHp * 0.02 || this.clock - (this.flashAt ?? -1) < 0.3) return;
      this.flashAt = this.clock;
      this.uniforms.uFlash.value = e.crit ? 0.6 : 0.3;
      this.hurt = 1;
    }
    else if (e.type === "dash") this.leap = 0;
  }
  update(dt, speed) {
    const u = this.unit, el = this.el, slot = el?.seat, combat = !!u.fid && slot?.kind === "combat", engine = Game.engine;
    const d = dt * (combat ? speed : 1);
    this.clock += d;
    // Champions stream in; keep the token portrait until the model is ready.
    if (this.config && !this.broken) {
      const want = this.form(), record = assetFor(want);
      if (this.config.form) assetFor(this.config.form);
      if (record.status === "ready") { if (this.assetPath !== want.path || !this.root) { if (!this.api.budget()) return this.place(); try { this.loadModel(want, record); } catch (error) { this.broken = true; console.warn("3D actor fallback:", u.heroId, error); } } }
      if (this.root) this.addCompanion();
    }
    // ---- movement ----
    const g = this.goal(), dx = g.x - this.pos.x, dz = g.z - this.pos.z, dist = Math.hypot(dx, dz);
    let moving = false;
    if (this.drag) { const k = Math.min(1, dt * 18); this.pos.x += dx * k; this.pos.z += dz * k; this.pos.y += (g.y - this.pos.y) * k; this.tilt = Math.max(-0.4, Math.min(0.4, dx * 0.5)); }
    else {
      if (slot?.kind === "carousel" || slot?.kind === "stand") { this.pos.x = g.x; this.pos.z = g.z; moving = slot.kind === "carousel"; }
      else if (dist > 0.001) {
        const hop = this.leap !== undefined || (!combat && dist > 0.1);
        const v = hop ? Math.max(11, dist * 7) : View.HEX / 0.33 * Math.max(1, dist / View.HEX);
        const step = Math.min(dist, v * d);
        this.pos.x += (dx / dist) * step; this.pos.z += (dz / dist) * step;
        moving = combat && this.leap === undefined && dist > 0.05;
        if (this.leap !== undefined) this.pos.y = Math.min(1.4, dist * 0.35);
      } else this.leap = undefined;
      const ground = g.y || 0;
      if (this.leap === undefined && this.pos.y !== ground) {
        this.vy = (this.vy || 0) - 34 * dt;
        this.pos.y += this.vy * dt;
        if (this.pos.y <= ground) { this.pos.y = ground; if (this.vy < -4) { this.api.fx.smoke(new THREE.Vector3(this.pos.x, 0.1, this.pos.z), 0xb8b0a0, 5, { size: 0.4, life: 0.5, alpha: 0.35 }); this.pop = 0.6; } this.vy = 0; }
      }
      this.tilt = (this.tilt || 0) * 0.8;
    }
    this.walk += ((moving ? 1 : 0) - this.walk) * Math.min(1, d * 12);
    // ---- facing ----
    let aim = null;
    if (g.yaw !== undefined) aim = g.yaw;
    else if (combat && u.alive) {
      if (moving) aim = Math.atan2(dx, dz);
      else if (u.target) { const t = this.api.actorOf(u.target); const p = t ? t.pos : View.world(u.target.x, u.target.y); if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 0.2) aim = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
    } else if (!combat) aim = this.side ? 0 : Math.PI;
    if (aim !== null) { let t = aim - this.yaw; t = Math.atan2(Math.sin(t), Math.cos(t)); this.yaw += t * Math.min(1, dt * 11); }
    // ---- state ----
    this.attackT += d; this.castT += d;
    this.pop = Math.max(0, this.pop - dt * 3.5);
    this.uniforms.uFlash.value = Math.max(0, this.uniforms.uFlash.value - dt * 5);
    let paused = false;
    if (combat && engine) {
      if (!u.alive && !this.dead) { this.dead = true; this.deadT = 0; this.play(this.current && this.clips().death, true); }
      if (this.dead) {
        this.deadT += d;
        const wait = Math.min(1, this.action && this.clip === this.clips?.()?.death ? this.action.getClip().duration * 0.8 : 0.35);
        const k = (this.deadT - wait) / 0.7;
        this.uniforms.uDissolve.value = Math.max(0, Math.min(1.05, k));
        if (this.creature) { this.holder.rotation.x = -Math.min(1.35, this.deadT * 4); this.holder.scale.setScalar(Math.max(0.001, 1 - Math.max(0, k))); }
        this.ring.material.opacity = Math.max(0, 0.6 - this.deadT);
        if (this.halo) this.halo.visible = false;
        if (k > 0 && k < 1 && Math.random() < dt * 40) this.api.fx.part({ x: this.pos.x + (Math.random() - 0.5), y: Math.random() * this.height, z: this.pos.z + (Math.random() - 0.5), vx: 0, vy: 1.4, vz: 0, life: 0.8, size: 0.17, color: this.side ? 0xff8a5a : 0x7ae0ff, power: 2.4 });
        if (k >= 1.05) { this.group.visible = false; this.gone = true; }
      } else {
        const stun = engine.has(u, "stun"), chan = engine.has(u, "channel") && !stun, burn = engine.has(u, "burn"), cold = engine.has(u, "slow") || engine.has(u, "root");
        paused = stun;
        const tint = this.uniforms.uTint.value, k = Math.min(1, dt * 8);
        tint.r += ((cold ? 0.62 : 1) - tint.r) * k; tint.g += ((cold ? 0.88 : burn ? 0.72 : 1) - tint.g) * k; tint.b += ((cold ? 1.35 : burn ? 0.55 : 1) - tint.b) * k;
        this.uniforms.uRim.value += (((engine.has(u, "immune") || engine.has(u, "immortal") ? 2.4 : u.mana >= u.manaMax && u.manaMax ? 1.1 : 0.55)) - this.uniforms.uRim.value) * k;
        const ghost = engine.has(u, "untargetable");
        this.holder.visible = !ghost || Math.sin(this.api.stage.time * 40) > -0.2;
        if (burn && Math.random() < dt * 14) this.api.fx.part({ x: this.pos.x + (Math.random() - 0.5) * 0.7, y: 0.3 + Math.random(), z: this.pos.z + (Math.random() - 0.5) * 0.7, vx: 0, vy: 1.7, vz: 0, life: 0.5, size: 0.32, color: 0xff7a2a, power: 1.9 });
        if (stun && Math.random() < dt * 16) { const a = this.api.stage.time * 7; this.api.fx.part({ x: this.pos.x + Math.cos(a) * 0.45, y: this.height + 0.15, z: this.pos.z + Math.sin(a) * 0.45, vx: 0, vy: 0, vz: 0, life: 0.45, size: 0.34, color: 0xffe27a, type: 3, power: 2.2 }); }
        this.hold = Math.max(0, this.hold - d);
        if (this.current) {
          const clips = this.clips();
          if (chan && clips.channel) this.play(clips.channel);
          else if (!this.hold) {
            if (this.follow) { this.play(this.follow, true); this.follow = null; this.hold = Math.min(0.4, this.action.getClip().duration); }
            else if (this.config.guard && engine.has(u, "reduction")) this.play(this.config.guard);
            else this.play(moving ? clips.run : clips.idle);
          }
        }
      }
    } else if (this.current) this.play(moving || this.drag ? this.clips().run : this.clips().idle);
    // Melee pieces lunge into the blow, ranged pieces recoil.
    const lt = this.attackT / 0.3, lunge = lt < 1 ? Math.sin(lt * Math.PI) * (u.range > 1 ? -0.1 : 0.3) : 0;
    this.holder.position.set(0, 0, lunge);
    if (this.hurt > 0) { this.hurt = Math.max(0, this.hurt - dt * 9); this.holder.position.x = Math.sin(this.hurt * 18) * 0.05; }
    const p = Math.sin(this.pop * Math.PI) * 0.12;
    if (!this.dead) this.holder.scale.set(1 + p, 1 + p * 0.6 + (this.drag ? 0.04 : 0), 1 + p);
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, 0, -(this.tilt || 0));
    this.holder.rotation.y = this.yaw;
    this.ring.visible = !this.drag && slot?.kind !== "stand";
    if (this.halo) this.halo.rotation.y += dt * (u.star === 3 ? 1.4 : 0.5);
    if (u.star === 3 && !this.dead && Math.random() < dt * 5) this.api.fx.part({ x: this.pos.x + (Math.random() - 0.5) * 1.3, y: 0.1, z: this.pos.z + (Math.random() - 0.5) * 1.3, vx: 0, vy: 1.1, vz: 0, life: 1.1, size: 0.18, color: 0xffd860, type: 3, power: 2.4, spin: 2 });
    if (this.creature) this.creature.animate(this.clock, { walk: this.walk, attack: this.attackT / 0.4, dance: 0 });
    else if (this.mixer && !this.gone) { this.mixer.update(paused ? 0 : d); this.pet?.mixer.update(paused ? 0 : d); }
    this.place();
  }
  // Keep the health bar / hit target glued to the model.
  place() {
    const el = this.el;
    if (!el || this.drag) return;
    const p = View.project(this.pos.x, 0, this.pos.z);
    if (el.seat?.kind === "bench") {
      if (this.px !== "b") { this.px = "b"; el.style.left = el.style.top = ""; }
      return;
    }
    const x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2;
    if (this.px !== x) el.style.left = (this.px = x) + "px";
    if (this.py !== y) { el.style.top = (this.py = y) + "px"; el.style.zIndex = Math.round(y); }
  }
  dispose() {
    this.api.scene.remove(this.group);
    if (this.pet) this.pet.mixer.stopAllAction();
    this.releaseModel();
    this.ring.material.dispose();
    this.halo?.material.dispose();
    if (this.el) this.el.classList.remove("has-3d");
  }
}

// ---------- little legends ----------
export class Legend {
  constructor(api, id) {
    this.api = api;
    this.id = LEGENDS[id] ? id : "bubble";
    this.model = LEGENDS[this.id]();
    this.group = new THREE.Group();
    this.group.add(this.model.root);
    this.model.root.scale.setScalar(1.15);
    this.pos = new THREE.Vector3();
    this.goal = new THREE.Vector3();
    this.state = { walk: 0, dance: 0 };
    this.clock = Math.random() * 10;
    this.yaw = Math.PI;
    this.home = Math.PI;
    api.scene.add(this.group);
  }
  set(x, z, now) { this.goal.set(x, 0, z); if (now) this.pos.copy(this.goal); }
  dance(t = 2) { this.danceT = t; }
  hit() { this.hitT = 0.6; }
  update(dt) {
    this.clock += dt;
    const dx = this.goal.x - this.pos.x, dz = this.goal.z - this.pos.z, dist = Math.hypot(dx, dz), moving = dist > 0.03;
    if (moving) { const s = Math.min(dist, Math.max(6.5, dist * 5) * dt); this.pos.x += (dx / dist) * s; this.pos.z += (dz / dist) * s; }
    this.danceT = Math.max(0, (this.danceT || 0) - dt);
    this.hitT = Math.max(0, (this.hitT || 0) - dt);
    this.state.walk += ((moving ? 1 : 0) - this.state.walk) * Math.min(1, dt * 10);
    this.state.dance += ((this.danceT > 0 ? 1 : 0) - this.state.dance) * Math.min(1, dt * 7);
    const aim = moving ? Math.atan2(dx, dz) : this.home;
    const t = Math.atan2(Math.sin(aim - this.yaw), Math.cos(aim - this.yaw));
    this.yaw += t * Math.min(1, dt * 9);
    this.group.position.copy(this.pos);
    if (this.hitT) this.group.position.x += Math.sin(this.hitT * 50) * 0.09;
    this.group.rotation.set(this.hitT * -0.7, this.yaw, 0);
    this.model.animate(this.clock, this.state);
    if (this.id === "ember" && Math.random() < dt * 9) this.api.fx.part({ x: this.pos.x - Math.sin(this.yaw) * 0.55, y: 1.05, z: this.pos.z - Math.cos(this.yaw) * 0.55, vx: 0, vy: 1, vz: 0, life: 0.5, size: 0.24, color: 0xff8a2a, power: 2 });
  }
  dispose() { this.api.scene.remove(this.group); }
}
