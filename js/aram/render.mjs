// 海克斯大乱斗 · three.js 场景：嚎哭深渊风格的冰桥、建筑、英雄模型与特效。
import * as THREE from "../../tmp/3d/node_modules/three/build/three.module.js";
import { GLTFLoader } from "../../tmp/3d/node_modules/three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "../../tmp/3d/node_modules/three/examples/jsm/utils/SkeletonUtils.js";
import manifest from "../../assets/models/manifest.json";
import { MAP } from "./sim.mjs";

const TEAM = [0x3aa8ff, 0xff4a4a];
const TEAM_CSS = ["#4db4ff", "#ff5d55"];
const FX = { magic: 0x8fd8ff, phys: 0xffb45e, gold: 0xffe08a, heal: 0x6dffa0, bolt: 0xc8b8ff };
const loader = new GLTFLoader();
const assets = new Map();
function loadAsset(path) {
  if (!assets.has(path))
    assets.set(path, loader.loadAsync(path).then((asset) => {
      asset.scene.traverse((o) => {
        if (o.isMesh && o.material?.userData?.visible === false) o.visible = false;
        if (o.isSkinnedMesh) o.frustumCulled = false;
      });
      return asset;
    }).catch((error) => { console.warn("模型加载失败，使用占位体：", path, error); return null; }));
  return assets.get(path);
}
export function preloadHeroes(ids, onProgress) {
  let done = 0;
  return Promise.all(ids.map((id) => {
    const c = manifest[id];
    return (c ? loadAsset(c.path) : Promise.resolve(null)).then(() => onProgress?.(++done, ids.length));
  }));
}
function normalize(root, height) {
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  root.traverse((o) => { if (o.isMesh && o.visible) { o.computeBoundingBox(); bounds.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y < 0.00001) throw new Error("Empty model bounds");
  const s = Math.min(height / size.y, (height * 1.7) / Math.max(size.x, size.z));
  root.scale.multiplyScalar(s);
  root.position.set(-center.x * s, -bounds.min.y * s, -center.z * s);
}
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function groundTexture() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#33475a";
  g.fillRect(0, 0, 512, 512);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const ox = x * 128 + (y % 2 ? 64 : 0), v = 40 + rnd() * 22;
    g.fillStyle = `rgb(${v},${v + 22},${v + 42})`;
    g.fillRect(ox + 3, y * 128 + 3, 122, 122);
    g.fillRect(ox - 512 + 3, y * 128 + 3, 122, 122);
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${200 + rnd() * 55},${225 + rnd() * 30},255,${rnd() * 0.09})`;
    g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 5, 1 + rnd() * 3);
  }
  g.strokeStyle = "rgba(170,220,255,.16)";
  for (let i = 0; i < 26; i++) {
    g.beginPath();
    let x = rnd() * 512, y = rnd() * 512;
    g.moveTo(x, y);
    for (let k = 0; k < 4; k++) g.lineTo((x += rnd() * 60 - 30), (y += rnd() * 60 - 30));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Renderer {
  constructor(canvas, overlay) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.ctx = overlay.getContext("2d");
    this.three = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.three.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.three.toneMapping = THREE.LinearToneMapping;
    this.three.toneMappingExposure = 1.15;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x071019);
    this.scene.fog = new THREE.Fog(0x071019, 34, 90);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 220);
    this.cam = { x: -50, z: 0, zoom: 1, locked: true };
    this.glow = glowTexture();
    this.views = new Map();
    this.transient = [];
    this.texts = [];
    this.marks = [];
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.v = new THREE.Vector3();
    this.shake = 0;
    this.buildWorld();
    this.resize();
  }
  setSim(sim) {
    for (const v of this.views.values()) this.scene.remove(v.group);
    this.views.clear();
    for (const t of this.transient) this.scene.remove(t.mesh);
    this.transient = [];
    this.texts = [];
    this.sim = sim;
    this.relicViews = sim.relics.map((r) => {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: 0x6dffa0 }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: 0x4dff9a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      halo.scale.set(3.4, 3.4, 1);
      m.add(halo);
      m.position.set(r.x, 1, r.z);
      this.scene.add(m);
      this.transient.push({ mesh: m, life: Infinity, relic: r });
      return m;
    });
    if (sim.player) { this.cam.x = sim.player.x; this.cam.z = sim.player.z; }
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.three.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.overlay.width = w * dpr;
    this.overlay.height = h * dpr;
    this.dpr = dpr; this.w = w; this.h = h;
  }

  // ---------- static world ----------
  buildWorld() {
    const S = this.scene;
    S.add(new THREE.HemisphereLight(0xcfe8ff, 0x1a2a3a, 1.55));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.7);
    sun.position.set(-8, 22, 14);
    S.add(sun);
    const tex = groundTexture();
    const lane = new THREE.Mesh(new THREE.BoxGeometry(MAP.half * 2 + 4, 1.2, MAP.width * 2 + 1), [
      new THREE.MeshStandardMaterial({ color: 0x1c2b39 }), new THREE.MeshStandardMaterial({ color: 0x1c2b39 }),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05 }), new THREE.MeshStandardMaterial({ color: 0x142230 }),
      new THREE.MeshStandardMaterial({ color: 0x223648 }), new THREE.MeshStandardMaterial({ color: 0x223648 }),
    ]);
    tex.repeat.set(16, 1.5);
    lane.position.y = -0.6;
    S.add(lane);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x4a6b86, roughness: 0.6 });
    const iceMat = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x1d6f9e, emissiveIntensity: 0.6, roughness: 0.25, transparent: true, opacity: 0.9 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(MAP.half * 2 + 4, 0.7, 0.5), railMat);
      rail.position.set(0, 0.2, side * (MAP.width + 0.6));
      S.add(rail);
      for (let x = -MAP.half; x <= MAP.half; x += 8) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.7, 6), railMat);
        post.position.set(x, 0.75, side * (MAP.width + 0.6));
        S.add(post);
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), iceMat);
        cap.position.set(x, 1.85, side * (MAP.width + 0.6));
        S.add(cap);
      }
    }
    // 桥下的支柱与远处冰峰
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const rock = new THREE.MeshStandardMaterial({ color: 0x1b2c3d, roughness: 1, flatShading: true });
    for (let x = -MAP.half; x <= MAP.half; x += 15) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 40, 7), rock);
      pillar.position.set(x, -21, 0);
      S.add(pillar);
    }
    for (let i = 0; i < 46; i++) {
      const h = 10 + rnd() * 30, peak = new THREE.Mesh(new THREE.ConeGeometry(2 + rnd() * 5, h, 5), i % 3 ? rock : iceMat);
      const far = rnd() < 0.55;
      peak.position.set(-75 + rnd() * 150, -26 + h / 2 + rnd() * 6, far ? -(12 + rnd() * 32) : 10 + rnd() * 14);
      if (!far) peak.position.y -= 12;
      peak.rotation.y = rnd() * 3;
      S.add(peak);
    }
    // 泉水平台
    for (const team of [0, 1]) {
      const s = team ? 1 : -1;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.16, 40), new THREE.MeshStandardMaterial({ color: TEAM[team], emissive: TEAM[team], emissiveIntensity: 0.35, transparent: true, opacity: 0.4 }));
      pad.position.set(s * MAP.fountain, 0.06, 0);
      S.add(pad);
    }
    // 飘雪
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rnd() * 70 - 35; pos[i * 3 + 1] = rnd() * 20; pos[i * 3 + 2] = rnd() * 40 - 22; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdff3ff, size: 0.13, transparent: true, opacity: 0.75, depthWrite: false }));
    S.add(this.snow);
    // 移动指示与射程圈
    this.moveMark = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 24), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0, depthWrite: false }));
    this.moveMark.rotation.x = -Math.PI / 2;
    this.moveMark.position.y = 0.05;
    S.add(this.moveMark);
    this.rangeRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    this.rangeRing.rotation.x = -Math.PI / 2;
    this.rangeRing.position.y = 0.06;
    this.rangeRing.visible = false;
    S.add(this.rangeRing);
    this.geo = {
      body: new THREE.CylinderGeometry(0.28, 0.4, 0.9, 8), head: new THREE.SphereGeometry(0.26, 10, 8), orb: new THREE.SphereGeometry(0.16, 8, 6),
      blade: new THREE.BoxGeometry(0.08, 0.7, 0.14), cannon: new THREE.CylinderGeometry(0.2, 0.26, 1, 8), ball: new THREE.SphereGeometry(1, 12, 10),
      disc: new THREE.CircleGeometry(1, 40), ring: new THREE.RingGeometry(0.86, 1, 48), shadow: new THREE.CircleGeometry(1, 20),
    };
    this.shared = new Set(Object.values(this.geo));
    this.mat = {
      team: TEAM.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, emissive: c, emissiveIntensity: 0.18 })),
      dark: new THREE.MeshStandardMaterial({ color: 0x2b3441, roughness: 0.7 }), steel: new THREE.MeshStandardMaterial({ color: 0xb9c6d2, metalness: 0.6, roughness: 0.35 }),
      shadow: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
      stone: new THREE.MeshStandardMaterial({ color: 0x566b7e, roughness: 0.8, flatShading: true }),
    };
  }
  makeStructure(u) {
    const g = new THREE.Group(), color = TEAM[u.team];
    const crystalMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.1, roughness: 0.2, transparent: true, opacity: 0.92 });
    const add = (geo, mat, y, sx = 1, sy = 1) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.scale.set(sx, sy, sx); g.add(m); return m; };
    let crystal;
    if (u.type === "tower") {
      add(new THREE.CylinderGeometry(1.25, 1.5, 0.7, 8), this.mat.stone, 0.35);
      add(new THREE.CylinderGeometry(0.65, 1.05, 3.2, 8), this.mat.stone, 2.3);
      add(new THREE.CylinderGeometry(1, 0.7, 0.5, 8), this.mat.dark, 4.1);
      crystal = add(new THREE.OctahedronGeometry(0.75), crystalMat, 5.3, 1, 1.5);
    } else if (u.type === "inhib") {
      add(new THREE.CylinderGeometry(1.5, 1.7, 0.5, 10), this.mat.stone, 0.25);
      add(new THREE.TorusGeometry(1.15, 0.12, 8, 24), this.mat.steel, 1.5).rotation.x = Math.PI / 2;
      crystal = add(new THREE.IcosahedronGeometry(0.85), crystalMat, 1.6);
    } else {
      add(new THREE.CylinderGeometry(2.6, 3, 0.7, 12), this.mat.stone, 0.35);
      add(new THREE.CylinderGeometry(1.5, 2.1, 1, 8), this.mat.dark, 1.1);
      crystal = add(new THREE.OctahedronGeometry(1.5), crystalMat, 3.6, 1, 1.5);
      const ring = add(new THREE.TorusGeometry(2.2, 0.1, 8, 40), this.mat.steel, 3.4);
      ring.rotation.x = Math.PI / 2.4;
      g.userData.ring = ring;
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
    halo.scale.setScalar(u.type === "nexus" ? 9 : 5);
    halo.position.copy(crystal.position);
    g.add(halo);
    g.userData.crystal = crystal;
    g.userData.halo = halo;
    if (u.type !== "nexus") g.scale.setScalar(0.85);
    return g;
  }
  makeMinion(u) {
    const g = new THREE.Group(), k = u.type === "super" ? 1.5 : u.type === "cannon" ? 1.2 : 0.88;
    const body = new THREE.Mesh(u.type === "cannon" ? this.geo.cannon : this.geo.body, this.mat.team[u.team]);
    body.position.y = 0.55;
    const head = new THREE.Mesh(this.geo.head, this.mat.dark);
    head.position.y = 1.2;
    g.add(body, head);
    if (u.type === "caster") {
      const orb = new THREE.Mesh(this.geo.orb, new THREE.MeshBasicMaterial({ color: TEAM[u.team] }));
      orb.position.set(0.35, 1.25, 0.2);
      g.add(orb);
    } else {
      const blade = new THREE.Mesh(this.geo.blade, this.mat.steel);
      blade.position.set(0.38, 0.85, 0.25);
      blade.rotation.x = 0.7;
      g.add(blade);
    }
    g.scale.setScalar(k);
    return g;
  }
  viewOf(u) {
    let v = this.views.get(u.id);
    if (v) return v;
    const group = new THREE.Group();
    v = { u, group, x: u.x, z: u.z, t: 0 };
    if (u.kind === "struct") group.add((v.body = this.makeStructure(u)));
    else if (u.kind === "minion") group.add((v.body = this.makeMinion(u)));
    else this.makeHero(v);
    if (u.kind !== "struct") {
      const sh = new THREE.Mesh(this.geo.shadow, this.mat.shadow);
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.03;
      sh.scale.setScalar(u.r * 1.3);
      group.add(sh);
    }
    group.position.set(u.x, 0, u.z);
    this.scene.add(group);
    this.views.set(u.id, v);
    return v;
  }
  makeHero(v) {
    const u = v.u, isPlayer = u === this.sim.player;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.9, 32), new THREE.MeshBasicMaterial({ color: isPlayer ? 0x7dffb0 : TEAM[u.team], transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    v.group.add(ring);
    v.holder = new THREE.Group();
    v.group.add(v.holder);
    const ph = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.1, 4, 10), this.mat.team[u.team]);
    ph.position.y = 1;
    v.holder.add(ph);
    v.placeholder = ph;
    const config = manifest[u.heroId];
    if (!config) return;
    v.config = config;
    loadAsset(config.path).then((asset) => {
      if (!asset || !this.views.has(u.id)) return;
      try {
        const root = clone(asset.scene);
        v.mixer = new THREE.AnimationMixer(root);
        v.asset = asset;
        v.root = root;
        this.play(v, config.clips.idle);
        if (v.action) { v.mixer.update(v.action.getClip().duration * 0.35); }
        normalize(root, (config.height || 2) * 1.3);
        v.holder.remove(ph);
        v.holder.add(root);
      } catch (error) { console.warn("模型初始化失败：", u.heroId, error); }
    });
  }
  play(v, name, once = false, scale = 1) {
    if (!name || !v.mixer || (v.clip === name && !once)) return false;
    const clip = THREE.AnimationClip.findByName(v.asset.animations, name);
    if (!clip) return false;
    const next = v.mixer.clipAction(clip);
    if (v.action !== next) v.action?.fadeOut(0.12);
    next.reset().setEffectiveTimeScale(scale).setEffectiveWeight(1);
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.fadeIn(0.12).play();
    v.action = next;
    v.clip = name;
    return true;
  }

  // ---------- transient effects ----------
  fx(mesh, life, update) {
    this.scene.add(mesh);
    this.transient.push({ mesh, life, max: life, update });
  }
  flatMesh(geo, color, opacity = 0.6) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  ringFx(x, z, r, color, life = 0.45) {
    const m = this.flatMesh(this.geo.ring, color, 0.9);
    m.position.set(x, 0.08, z);
    this.fx(m, life, (k) => { m.scale.setScalar(r * (0.3 + 0.7 * (1 - k * k))); m.material.opacity = 0.9 * k; });
  }
  spark(x, z, color, size = 2.2, y = 1.1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.position.set(x, y, z);
    this.fx(s, 0.28, (k) => { s.scale.setScalar(size * (1.3 - k)); s.material.opacity = k; });
  }
  handle(e) {
    const c = FX[e.c] || 0xffffff;
    switch (e.t) {
      case "ring": this.ringFx(e.x, e.z, e.r, c); break;
      case "boom": {
        this.ringFx(e.x, e.z, e.r, c, 0.5);
        const d = this.flatMesh(this.geo.disc, c, 0.7);
        d.position.set(e.x, 0.07, e.z);
        d.scale.setScalar(e.r);
        this.fx(d, 0.35, (k) => (d.material.opacity = 0.7 * k));
        this.spark(e.x, e.z, c, e.r * 2.6, 0.8);
        if (this.near(e.x, e.z)) this.shake = Math.max(this.shake, 0.12);
        break;
      }
      case "hit": this.spark(e.x, e.z, c); break;
      case "bolt": {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 14, 6), new THREE.MeshBasicMaterial({ color: 0xd9ccff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.position.set(e.x, 7, e.z);
        this.fx(m, 0.3, (k) => (m.material.opacity = k));
        this.ringFx(e.x, e.z, e.r, 0xc8b8ff);
        this.spark(e.x, e.z, 0xc8b8ff, 4);
        break;
      }
      case "beam": {
        const a = new THREE.Vector3(e.a.x, 1.2, e.a.z), b = new THREE.Vector3(e.b.x, 1.2, e.b.z);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, a.distanceTo(b) || 0.1, 5), new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        this.fx(m, 0.22, (k) => (m.material.opacity = k));
        this.spark(e.b.x, e.b.z, c);
        break;
      }
      case "cone": {
        const m = this.flatMesh(new THREE.CircleGeometry(e.range, 24, e.ang - Math.PI / 2 - e.half, e.half * 2), c, 0.55);
        m.position.set(e.x, 0.09, e.z);
        this.fx(m, 0.35, (k) => { m.material.opacity = 0.55 * k; }, true);
        break;
      }
      case "blink": this.ringFx(e.x, e.z, 1.3, 0xfff0a8, 0.3); this.spark(e.x, e.z, 0xfff0a8, 3); break;
      case "level": this.ringFx(e.u.x, e.u.z, 2.2, 0xffe08a, 0.7); break;
      case "revive": this.ringFx(e.u.x, e.u.z, 3.5, 0xffb060, 0.9); this.spark(e.u.x, e.u.z, 0xffb060, 6); break;
      case "respawn": this.ringFx(e.u.x, e.u.z, 2, TEAM[e.u.team], 0.6); break;
      case "shield": this.ringFx(e.u.x, e.u.z, 1.2, 0xffffff, 0.35); break;
      case "mark": this.marks.push({ u: e.u, until: this.sim.time + e.dur }); break;
      case "text": {
        if (!this.near(e.x, e.z, 26)) break;
        if (this.texts.length > 70) this.texts.shift();
        this.texts.push({ x: e.x + (Math.random() - 0.5) * 0.8, z: e.z, s: e.s, k: e.k, life: 0.9, mine: e.mine });
        break;
      }
      case "attack": {
        const v = this.views.get(e.u.id);
        if (v?.mixer && v.lock !== "cast") {
          const clips = v.config.clips, name = e.u.attacks % 2 ? clips.attack : clips.attack2 || clips.attack;
          const clip = THREE.AnimationClip.findByName(v.asset.animations, name);
          if (clip) {
            const hold = Math.min(clip.duration, (1 / e.u.as) * 0.85);
            if (this.play(v, name, true, clip.duration / Math.max(0.12, hold))) { v.hold = hold; v.lock = "attack"; }
          }
        } else if (v && e.u.kind === "minion") v.swing = 0.25;
        if (e.u.kind === "struct") this.spark(e.u.x, e.u.z, TEAM[e.u.team], 3, 5.3);
        break;
      }
      case "cast": {
        const v = this.views.get(e.u.id);
        if (v?.mixer && v.config.clips.cast && this.play(v, v.config.clips.cast, true)) { v.hold = Math.min(0.9, v.action.getClip().duration); v.lock = "cast"; }
        this.spark(e.u.x, e.u.z, e.slot === 3 ? 0xffe08a : 0xa8dcff, e.slot === 3 ? 5 : 2.6, 1.4);
        break;
      }
      case "death": {
        const v = this.views.get(e.u.id);
        if (!v) break;
        v.dead = 0.0001;
        if (e.u.kind === "struct") { this.shake = 0.35; this.ringFx(e.u.x, e.u.z, 6, TEAM[e.u.team], 1); this.spark(e.u.x, e.u.z, 0xffffff, 12, 3); }
        if (v.mixer) { this.play(v, v.config.clips.death, true); v.lock = "dead"; }
        break;
      }
    }
  }
  near(x, z, r = 22) {
    return Math.abs(x - this.cam.x) < r;
  }

  // ---------- per-frame sync ----------
  frame(dt, simDt) {
    const sim = this.sim, now = sim.time;
    for (const e of sim.events) this.handle(e);
    // units
    for (const u of sim.units) {
      const v = this.viewOf(u);
      v.seen = now;
      const g = v.group;
      if (u.kind === "struct") {
        const c = v.body.userData.crystal;
        if (u.alive) {
          c.rotation.y += dt * 0.8;
          if (v.body.userData.ring) v.body.userData.ring.rotation.z += dt * 0.5;
          c.material.emissiveIntensity = u.vuln ? 1.1 : 0.55;
        } else if (v.dead) {
          v.dead += dt;
          c.visible = v.body.userData.halo.visible = false;
          v.body.scale.y = Math.max(0.28, 1 - v.dead * 1.4);
        }
        continue;
      }
      const moved = Math.hypot(u.x - v.x, u.z - v.z) > 0.0005;
      g.position.x += (u.x - g.position.x) * Math.min(1, dt * 22);
      g.position.z += (u.z - g.position.z) * Math.min(1, dt * 22);
      if (Math.hypot(u.x - g.position.x, u.z - g.position.z) > 3) g.position.set(u.x, 0, u.z);
      v.x = u.x; v.z = u.z;
      if (u.kind === "minion") {
        if (!u.alive) { v.dead = (v.dead || 0) + dt; g.position.y = -v.dead * 2.4; g.rotation.z = Math.min(1.3, v.dead * 4); continue; }
        v.body.rotation.y = u.face;
        v.t += dt * (moved ? 9 : 2);
        v.swing = Math.max(0, (v.swing || 0) - dt);
        v.body.position.y = Math.abs(Math.sin(v.t)) * (moved ? 0.12 : 0.03);
        v.body.rotation.x = v.swing * 2;
        continue;
      }
      // hero
      const holder = v.holder;
      if (!u.alive) {
        v.dead = (v.dead || 0.0001) + dt;
        if (v.mixer) v.mixer.update(simDt);
        g.visible = v.dead < 2.6;
        if (!v.mixer) holder.rotation.x = Math.min(1.5, v.dead * 5);
        continue;
      }
      if (v.dead) { v.dead = 0; g.visible = true; holder.rotation.x = 0; v.lock = null; v.clip = null; g.position.set(u.x, 0, u.z); }
      const spin = sim.has(u, "spin");
      if (spin) holder.rotation.y += dt * 16;
      else {
        let d = u.face - holder.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        holder.rotation.y += d * Math.min(1, dt * 16);
      }
      holder.scale.setScalar(u.size || 1);
      if (v.mixer) {
        v.hold = Math.max(0, (v.hold || 0) - simDt);
        const stunned = sim.has(u, "stun");
        if (!v.hold || (moved && v.lock === "attack")) {
          v.lock = null;
          const clips = v.config.clips;
          this.play(v, moved || u.dash ? clips.run : spin && clips.channel ? clips.channel : clips.idle);
        }
        v.mixer.update(stunned ? 0 : simDt * (moved && !v.lock ? Math.min(1.6, u.ms / 3.3) : 1));
      } else if (v.placeholder) v.placeholder.position.y = 1 + (moved ? Math.abs(Math.sin(now * 10)) * 0.15 : 0);
    }
    for (const [id, v] of this.views) {
      if (v.seen !== now && v.u.kind === "minion") { this.scene.remove(v.group); this.views.delete(id); }
    }
    this.syncShots(sim.missiles, "m", (m, mesh) => { mesh.position.set(m.x, 1.2, m.z); }, (m) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: m.src.kind === "hero" ? (m.src.scale === "ap" ? 0xa9dcff : 0xffd49a) : TEAM[m.src.team], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.scale.setScalar(m.src.kind === "struct" ? 2.4 : m.src.kind === "hero" ? 1.5 : 0.9);
      return s;
    }, (m) => m.ranged);
    this.syncShots(sim.projectiles, "p", (p, mesh) => { mesh.position.set(p.x, 1.1, p.z); }, (p) => {
      const g = new THREE.Group(), color = FX[p.color];
      const core = new THREE.Mesh(this.geo.ball, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      core.scale.set(p.radius * 0.45, p.radius * 0.45, p.radius * 1.5);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      halo.scale.setScalar(p.radius * 5.5);
      g.add(core, halo);
      g.rotation.y = Math.atan2(p.ux, p.uz);
      return g;
    });
    this.syncShots(sim.zones, "z", (z, mesh) => {
      mesh.position.set(z.x, 0.07, z.z);
      const fill = mesh.userData.fill;
      if (z.kind === "aoe") { const k = Math.min(1, (now - z.born) / Math.max(0.05, z.at - z.born)); fill.scale.setScalar(Math.max(0.02, k)); }
      else fill.material.opacity = 0.16 + 0.1 * Math.sin(now * 10);
    }, (z) => {
      const g = new THREE.Group(), color = z.team === sim.player?.team ? FX[z.color] : 0xff5a4a;
      const ring = this.flatMesh(this.geo.ring, color, 0.85), fill = this.flatMesh(this.geo.disc, color, 0.28);
      g.add(ring, fill);
      g.userData.fill = fill;
      g.scale.setScalar(z.radius);
      return g;
    });
    // transient
    for (let i = this.transient.length - 1; i >= 0; i--) {
      const t = this.transient[i];
      if (t.relic) { t.mesh.visible = t.relic.alive; t.mesh.rotation.y += dt * 1.5; t.mesh.position.y = 1 + Math.sin(now * 2 + t.relic.id) * 0.15; continue; }
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.material?.dispose?.();
        if (t.mesh.geometry && !this.shared.has(t.mesh.geometry)) t.mesh.geometry.dispose();
        this.transient.splice(i, 1);
      }
      else t.update(t.life / t.max);
    }
    if (this.moveMark.material.opacity > 0) { this.moveMark.material.opacity -= dt * 1.6; this.moveMark.scale.setScalar(1 + this.moveMark.material.opacity * 0.6); }
    // camera
    const p = sim.player;
    if (this.cam.locked && p) { this.cam.x += (p.x - this.cam.x) * Math.min(1, dt * 9); this.cam.z += (p.z * 0.55 - this.cam.z) * Math.min(1, dt * 9); }
    this.cam.x = Math.max(-MAP.half, Math.min(MAP.half, this.cam.x));
    this.shake = Math.max(0, this.shake - dt);
    const sk = this.shake * 1.2, zoom = this.cam.zoom;
    this.camera.position.set(this.cam.x + (Math.random() - 0.5) * sk, 19 * zoom, this.cam.z + 12.5 * zoom + (Math.random() - 0.5) * sk);
    this.camera.lookAt(this.cam.x, 0, this.cam.z - 1);
    this.snow.position.set(this.cam.x, 0, 0);
    const arr = this.snow.geometry.attributes.position;
    for (let i = 0; i < arr.count; i++) { let y = arr.getY(i) - dt * (1.2 + (i % 5) * 0.3); if (y < 0) y += 20; arr.setY(i, y); arr.setX(i, arr.getX(i) + dt * 0.5 > 35 ? -35 : arr.getX(i) + dt * 0.5); }
    arr.needsUpdate = true;
    this.three.render(this.scene, this.camera);
    this.drawOverlay(dt);
  }
  syncShots(list, prefix, place, make, filter) {
    const store = (this["s_" + prefix] ||= new Map());
    const live = new Set();
    for (const o of list) {
      if (filter && !filter(o)) continue;
      live.add(o.id);
      let mesh = store.get(o.id);
      if (!mesh) { mesh = make(o); this.scene.add(mesh); store.set(o.id, mesh); }
      place(o, mesh);
    }
    for (const [id, mesh] of store) if (!live.has(id)) { this.scene.remove(mesh); store.delete(id); }
  }
  showRange(r) {
    const p = this.sim?.player;
    this.rangeRing.visible = !!(r && p?.alive);
    if (this.rangeRing.visible) { this.rangeRing.position.set(p.x, 0.06, p.z); this.rangeRing.scale.setScalar(r); }
  }
  markMove(x, z, attack) {
    this.moveMark.position.set(x, 0.05, z);
    this.moveMark.material.color.set(attack ? 0xff6a5a : 0x7dffb0);
    this.moveMark.material.opacity = 1;
  }

  // ---------- overlay ----------
  project(x, y, z) {
    this.v.set(x, y, z).project(this.camera);
    return [(this.v.x * 0.5 + 0.5) * this.w, (-this.v.y * 0.5 + 0.5) * this.h, this.v.z];
  }
  drawOverlay(dt) {
    const g = this.ctx, sim = this.sim, me = sim.player;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.textAlign = "center";
    for (const u of sim.units) {
      if (!u.alive || !this.near(u.x, u.z, 30)) continue;
      const top = u.kind === "hero" ? 2.9 * (u.size || 1) : u.kind === "minion" ? (u.type === "super" ? 2.4 : 1.7) : u.type === "tower" ? 6.6 : u.type === "nexus" ? 6.4 : 3.2;
      const [sx, sy, sz] = this.project(u.x, top, u.z);
      if (sz > 1 || sx < -80 || sx > this.w + 80) continue;
      const hero = u.kind === "hero", w = hero ? 92 : u.kind === "minion" ? 38 : 110, h = hero ? 11 : u.kind === "minion" ? 5 : 9;
      const x = sx - w / 2, y = sy - h;
      const shield = sim.shieldOf(u), total = Math.max(u.maxHp, u.hp + shield);
      g.fillStyle = "rgba(4,10,16,.85)";
      g.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
      g.fillStyle = hero && u === me ? "#5fe38a" : me && u.team === me.team ? "#4db4ff" : "#ff5d55";
      if (!me) g.fillStyle = TEAM_CSS[u.team];
      g.fillRect(x, y, (w * Math.max(0, u.hp)) / total, h);
      if (shield > 0) { g.fillStyle = "#f2f6ff"; g.fillRect(x + (w * u.hp) / total, y, (w * shield) / total, h); }
      if (hero) {
        g.fillStyle = "rgba(0,0,0,.45)";
        for (let v = 300; v < total; v += 300) g.fillRect(x + (w * v) / total, y, 1, h * (v % 900 ? 0.5 : 1));
        g.fillStyle = "#0b1620";
        g.fillRect(x - 19, y - 3, 18, h + 6);
        g.fillStyle = "#f0e2b8";
        g.font = "bold 11px sans-serif";
        g.fillText(u.level, x - 10, y + h - 1);
        g.font = "600 12px 'Microsoft YaHei',sans-serif";
        g.fillStyle = u === me ? "#b9ffd0" : u.team === (me ? me.team : 0) ? "#cfe9ff" : "#ffd0cc";
        g.strokeStyle = "rgba(0,0,0,.8)";
        g.lineWidth = 3;
        g.strokeText(u.name, sx, y - 6);
        g.fillText(u.name, sx, y - 6);
        if (sim.has(u, "stun")) { g.fillStyle = "#ffe08a"; g.font = "bold 13px sans-serif"; g.fillText("✦ 眩晕", sx, y - 22); }
        else if (sim.has(u, "slow")) { g.fillStyle = "#9fdcff"; g.font = "bold 12px sans-serif"; g.fillText("减速", sx, y - 22); }
      } else if (u.kind === "struct" && !u.vuln) { g.fillStyle = "rgba(220,235,255,.75)"; g.font = "11px sans-serif"; g.fillText("不可攻击", sx, y - 5); }
    }
    this.marks = this.marks.filter((m) => m.until > sim.time && m.u.alive);
    for (const m of this.marks) {
      const [sx, sy] = this.project(m.u.x, 4.2, m.u.z);
      g.fillStyle = "#ff7a6a"; g.font = "bold 20px sans-serif"; g.fillText("☠ " + (m.until - sim.time).toFixed(1), sx, sy);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { this.texts.splice(i, 1); continue; }
      const [sx, sy] = this.project(t.x, 2.4 + (0.9 - t.life) * 2.2, t.z);
      const big = t.k === "crit";
      g.font = `bold ${big ? 22 : t.mine ? 17 : 13}px 'Trebuchet MS',sans-serif`;
      g.globalAlpha = Math.min(1, t.life * 2.5);
      g.fillStyle = { phys: "#ffb36b", magic: "#8fd8ff", true: "#ffffff", crit: "#ff6a3d", heal: "#6dffa0", gold: "#ffd95e" }[t.k] || "#fff";
      g.strokeStyle = "rgba(0,0,0,.85)";
      g.lineWidth = 3;
      g.strokeText(t.s, sx, sy);
      g.fillText(t.s, sx, sy);
      g.globalAlpha = 1;
    }
  }

  // ---------- picking ----------
  ground(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), this.camera);
    const hit = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    return hit ? { x: hit.x, z: hit.z } : null;
  }
  pickEnemy(clientX, clientY) {
    const me = this.sim.player, rect = this.canvas.getBoundingClientRect(), cx = clientX - rect.left, cy = clientY - rect.top;
    let best = null, bestD = 1e9;
    for (const u of this.sim.units) {
      if (!u.alive || !me || u.team === me.team || (u.kind === "struct" && !u.vuln)) continue;
      const tall = u.kind === "hero" ? 2.4 : u.kind === "minion" ? 1.3 : 4.5;
      const [x0, y0, z0] = this.project(u.x, 0, u.z), [, y1] = this.project(u.x, tall, u.z);
      if (z0 > 1) continue;
      const half = u.kind === "struct" ? 46 : u.kind === "hero" ? 34 : 22;
      if (cx < x0 - half || cx > x0 + half || cy < y1 - 8 || cy > y0 + 12) continue;
      const d = Math.hypot(cx - x0, cy - (y0 + y1) / 2) - (u.kind === "hero" ? 30 : 0);
      if (d < bestD) { bestD = d; best = u; }
    }
    return best;
  }
}
export { manifest };
