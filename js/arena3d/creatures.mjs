// Original procedural models: jungle monsters and the eight little legends.
// Every builder returns { root, height, animate(t, state) } and faces +z.
// state: { walk 0..1, attack 0..1, cast 0..1, dance 0..1 }
import { THREE } from "./stage.mjs";
import { displace } from "./world.mjs";

const S = new Map();
const mat = (color, o = {}) => {
  const key = color + JSON.stringify(o);
  if (!S.has(key)) S.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o }));
  return S.get(key);
};
const glow = (c, p = 2.4) => mat(0x101010, { emissive: c, emissiveIntensity: p, roughness: 0.4 });
const G = {
  ball: new THREE.SphereGeometry(1, 28, 20), low: new THREE.IcosahedronGeometry(1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), cone: new THREE.ConeGeometry(1, 1, 14), cone4: new THREE.ConeGeometry(1, 1, 5), box: new THREE.BoxGeometry(1, 1, 1), torus: new THREE.TorusGeometry(1, 0.22, 8, 24),
};
const rocky = (s) => displace(new THREE.IcosahedronGeometry(1, 2), 0.28, 1.5, s);
function part(parent, geo, m, p, s = 1, r = [0, 0, 0]) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p);
  typeof s === "number" ? o.scale.setScalar(s) : o.scale.set(...s);
  o.rotation.set(...r);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
function joint(parent, p, r = [0, 0, 0]) {
  const g = new THREE.Group();
  g.position.set(...p);
  g.rotation.set(...r);
  parent.add(g);
  return g;
}
const sin = Math.sin, abs = Math.abs;
// Big friendly eyes with highlights.
function eyes(parent, y, z, gap, r, o = {}) {
  const list = [];
  for (const s of [-1, 1]) {
    const g = joint(parent, [s * gap, y, z], [o.pitch || 0, s * (o.turn ?? 0.32), 0]);
    part(g, G.ball, mat(o.white || 0xffffff, { roughness: 0.25 }), [0, 0, 0], [r, r * 1.25, r * 0.45]);
    part(g, G.ball, o.iris ? glow(o.iris, 0.9) : mat(0x1c2a44, { roughness: 0.15 }), [0, -r * 0.05, r * 0.24], [r * 0.7, r * 0.92, r * 0.3]);
    part(g, G.ball, mat(0x080a14, { roughness: 0.05 }), [0, -r * 0.05, r * 0.36], [r * 0.42, r * 0.6, r * 0.22]);
    part(g, G.ball, glow(0xffffff, 1.3), [r * 0.24, r * 0.38, r * 0.56], r * 0.2);
    list.push(g);
  }
  return (t) => { const b = sin(t * 0.9 + gap * 40) > 0.985 ? 0.12 : 1; for (const g of list) g.scale.y += (b - g.scale.y) * 0.4; };
}
const cheeks = (p, y, z, gap, c) => [-1, 1].forEach((s) => part(p, G.ball, mat(c, { roughness: 0.9 }), [s * gap, y, z], [0.09, 0.055, 0.03], [0, s * 0.6, 0]));

// ---------- little legends ----------
function hopper(root, body, feet, extra) {
  return (t, st) => {
    const w = st.walk || 0, d = st.dance || 0, hop = abs(sin(t * 9)) * w, idle = sin(t * 2.4), dn = abs(sin(t * 6)) * d;
    body.position.y = body.userData.y + idle * 0.025 * (1 - w) + hop * 0.22 + dn * 0.32;
    const sq = 1 + idle * 0.02 - (1 - hop) * w * 0.09 - (1 - dn) * d * 0.1;
    body.scale.set(2 - sq, sq, 2 - sq);
    body.rotation.z = sin(t * 9) * 0.09 * w + sin(t * 6) * 0.2 * d;
    body.rotation.y = d * sin(t * 3) * 0.7;
    feet.forEach((f, i) => { f.position.y = f.userData.y + Math.max(0, sin(t * 9 + i * Math.PI)) * 0.13 * w + dn * 0.3; f.rotation.x = sin(t * 9 + i * Math.PI) * 0.6 * w; });
    extra?.(t, st);
  };
}
function legendBase(color, feetColor, o = {}) {
  const root = new THREE.Group(), body = joint(root, [0, o.y ?? 0.62, 0]);
  body.userData.y = body.position.y;
  const feet = [-1, 1].map((s) => { const f = joint(root, [s * 0.24, 0.1, 0.05]); f.userData.y = 0.1; part(f, G.ball, mat(feetColor), [0, 0, 0.06], [0.16, 0.1, 0.22]); return f; });
  return { root, body, feet, skin: mat(color, { roughness: 0.42 }) };
}
export const LEGENDS = {
  bubble() {
    const { root, body, feet, skin } = legendBase(0x3aa0ee, 0x2b7cc8);
    part(body, G.ball, skin, [0, 0, 0], [0.56, 0.55, 0.52]);
    part(body, G.cone, skin, [0, 0.6, -0.04], [0.3, 0.52, 0.3], [-0.16, 0, 0]);
    part(body, G.ball, mat(0xe8f8ff), [0, -0.13, 0.19], [0.4, 0.36, 0.36]);
    const fins = [-1, 1].map((s) => { const f = joint(body, [s * 0.5, 0.12, 0], [0, 0, s * -0.5]); for (let i = 0; i < 3; i++) part(f, G.cone, mat(0x8fe0ff, { roughness: 0.3 }), [s * 0.14, 0.1 - i * 0.12, 0], [0.09, 0.36, 0.03], [0, 0, s * (-1.1 - i * 0.35)]); return f; });
    const blink = eyes(body, 0.11, 0.44, 0.19, 0.13); cheeks(body, -0.06, 0.48, 0.3, 0xff9ab8);
    part(body, G.ball, mat(0xd8506a, { roughness: 0.3 }), [0, -0.09, 0.545], [0.07, 0.05, 0.02]);
    const orbs = [0, 1, 2].map((i) => part(root, G.ball, mat(0xbdf0ff, { transparent: true, opacity: 0.55, roughness: 0.05, emissive: 0x5ac8ff, emissiveIntensity: 0.6 }), [0, 1, 0], 0.08 + i * 0.03));
    return { root, height: 1.6, animate: hopper(root, body, feet, (t) => { blink(t); fins.forEach((f, i) => (f.rotation.y = sin(t * 5 + i) * 0.3)); orbs.forEach((o, i) => { const a = t * 1.3 + i * 2.1; o.position.set(sin(a) * 0.8, 0.9 + sin(t * 2 + i) * 0.2, Math.cos(a) * 0.8); }); }) };
  },
  ember() {
    const { root, body, feet, skin } = legendBase(0xf07a2c, 0x5a2c20);
    part(body, G.ball, skin, [0, 0, 0], [0.5, 0.48, 0.48]);
    part(body, G.ball, mat(0xfff0d8), [0, -0.12, 0.17], [0.36, 0.33, 0.36]);
    part(body, G.ball, mat(0xfff0d8), [0, -0.04, 0.45], [0.15, 0.1, 0.12]);
    part(body, G.ball, mat(0x2a1a1a, { roughness: 0.2 }), [0, 0, 0.57], [0.05, 0.035, 0.03]);
    const ears = [-1, 1].map((s) => { const e = joint(body, [s * 0.3, 0.4, -0.02], [0, 0, s * -0.28]); part(e, G.cone, skin, [0, 0.2, 0], [0.17, 0.5, 0.1]); part(e, G.cone, mat(0x4a2420), [0, 0.17, 0.05], [0.1, 0.34, 0.07]); return e; });
    const blink = eyes(body, 0.13, 0.4, 0.19, 0.115, { iris: 0xffb040 });
    const tail = joint(root, [0, 0.5, -0.4], [-0.7, 0, 0]);
    const fl = [0, 1, 2, 3].map((i) => part(tail, G.ball, i < 2 ? skin : glow(i === 2 ? 0xff7a1a : 0xffd060, 1.8), [0, 0.18 + i * 0.2, -i * 0.05], [0.2 - i * 0.025, 0.25, 0.2 - i * 0.025]));
    return { root, height: 1.35, flame: true, animate: hopper(root, body, feet, (t) => { blink(t); tail.rotation.z = sin(t * 3) * 0.35; fl.forEach((f, i) => (f.position.x = sin(t * 4 - i * 0.7) * 0.05 * i)); ears.forEach((e, i) => (e.rotation.x = sin(t * 2.1 + i * 2) > 0.93 ? 0.3 : 0)); }) };
  },
  frost() {
    const { root, body, feet, skin } = legendBase(0x2c4468, 0xf0a030, { y: 0.66 });
    part(body, G.ball, skin, [0, 0, 0], [0.47, 0.6, 0.45]);
    part(body, G.ball, mat(0xf4faff), [0, -0.08, 0.12], [0.37, 0.5, 0.38]);
    part(body, G.cone4, mat(0xf0a030, { roughness: 0.4 }), [0, 0.08, 0.52], [0.09, 0.2, 0.06], [1.6, 0, 0]);
    const blink = eyes(body, 0.21, 0.38, 0.16, 0.1);
    const wings = [-1, 1].map((s) => { const w = joint(body, [s * 0.44, 0.12, 0], [0, 0, s * 0.35]); part(w, G.ball, skin, [s * 0.05, -0.2, 0], [0.07, 0.29, 0.16]); return w; });
    part(body, G.ball, mat(0xc83a4a, { roughness: 0.95 }), [0, 0.42, -0.02], [0.4, 0.26, 0.38]);
    part(body, G.torus, mat(0xf6f0ea, { roughness: 1 }), [0, 0.38, 0], [0.37, 0.36, 0.45], [1.57, 0, 0]);
    part(body, G.ball, mat(0xf6f0ea, { roughness: 1 }), [0, 0.74, -0.04], 0.12);
    part(body, G.torus, mat(0x4aa8d8, { roughness: 1 }), [0, -0.13, 0.02], [0.41, 0.4, 0.4], [1.57, 0, 0]);
    return { root, height: 1.5, animate: hopper(root, body, feet, (t, st) => { blink(t); wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (0.35 + abs(sin(t * 7)) * (0.7 * (st.walk || 0) + 1.6 * (st.dance || 0))))); }) };
  },
  shade() {
    const { root, body, feet, skin } = legendBase(0x4a3478, 0x32225a);
    part(body, G.ball, skin, [0, 0, 0], [0.52, 0.46, 0.46]);
    part(body, G.ball, mat(0x6a4ca0), [0, -0.14, 0.16], [0.34, 0.27, 0.33]);
    const ears = [-1, 1].map((s) => { const e = joint(body, [s * 0.32, 0.34, 0], [0, 0, s * -0.35]); part(e, G.cone4, skin, [0, 0.16, 0], [0.16, 0.42, 0.12]); part(e, G.cone4, mat(0xd88ae8), [0, 0.13, 0.05], [0.09, 0.27, 0.07]); return e; });
    const blink = eyes(body, 0.06, 0.4, 0.2, 0.14, { white: 0xd8ff9a, iris: 0x7fff6a });
    for (const s of [-1, 1]) for (const k of [0, 1]) part(body, G.cyl, mat(0xe8dcff), [s * 0.42, -0.09 - k * 0.07, 0.34], [0.008, 0.3, 0.008], [0, 0, 1.57 + s * (0.12 + k * 0.2)]);
    part(body, G.ball, mat(0xd88ae8), [0, -0.05, 0.47], [0.04, 0.028, 0.03]);
    const tail = joint(root, [0, 0.42, -0.36], [-0.9, 0, 0]), seg = [];
    let p = tail; for (let i = 0; i < 6; i++) { const j = joint(p, [0, i ? 0.17 : 0, 0]); part(j, G.ball, i > 3 ? glow(0xb06aff, 1.3) : skin, [0, 0.08, 0], [0.085, 0.13, 0.085]); seg.push(j); p = j; }
    part(body, G.low, glow(0xc88aff, 2), [0, 0.32, 0.36], [0.06, 0.09, 0.03]);
    return { root, height: 1.25, animate: hopper(root, body, feet, (t) => { blink(t); seg.forEach((j, i) => { j.rotation.z = sin(t * 2.6 - i * 0.6) * 0.3; j.rotation.x = 0.16; }); ears[0].rotation.x = sin(t * 1.7) > 0.95 ? 0.4 : 0; }) };
  },
  pebble() {
    const { root, body, feet } = legendBase(0x8a8f98, 0x6a6f78, { y: 0.66 });
    const st = mat(0x8a9098, { flatShading: true, roughness: 0.95 });
    part(body, rocky(3), st, [0, 0, 0], [0.55, 0.52, 0.48]);
    part(body, rocky(8), mat(0x5fa04a, { flatShading: true, roughness: 1 }), [0, 0.38, -0.04], [0.46, 0.2, 0.42]);
    part(body, G.cone, mat(0xd8584a), [0.2, 0.62, 0], [0.13, 0.13, 0.13]); part(body, G.cyl, mat(0xf0e2c8), [0.2, 0.52, 0], [0.04, 0.16, 0.04]);
    const blink = eyes(body, 0.05, 0.42, 0.19, 0.105, { white: 0x20303a, iris: 0x6affd8 });
    for (const [x, y] of [[-0.32, -0.2], [0.34, -0.14], [0, -0.28]]) part(body, G.low, glow(0x6affd8, 1.8), [x, y, 0.38], [0.05, 0.07, 0.03]);
    const arms = [-1, 1].map((s) => { const a = joint(root, [s * 0.68, 0.62, 0.05]); part(a, rocky(s * 5 + 9), st, [0, -0.1, 0], [0.18, 0.24, 0.19]); return a; });
    return { root, height: 1.35, animate: hopper(root, body, feet, (t, s) => { blink(t); arms.forEach((a, i) => { a.position.y = 0.62 + sin(t * 2.4 + i * 1.4) * 0.06 + (s.dance || 0) * (0.5 + sin(t * 6 + i * 3) * 0.3); a.rotation.x = sin(t * 9 + i * 3.1) * 0.8 * (s.walk || 0); }); }) };
  },
  sprout() {
    const { root, body, feet, skin } = legendBase(0x86c84e, 0x6a4a2c);
    part(body, G.ball, skin, [0, 0, 0], [0.47, 0.52, 0.45]);
    part(body, G.ball, mat(0xf4ecc0), [0, -0.05, 0.14], [0.36, 0.38, 0.36]);
    const blink = eyes(body, 0.04, 0.44, 0.17, 0.11); cheeks(body, -0.11, 0.46, 0.27, 0xffa088);
    const stem = joint(body, [0, 0.46, 0]); part(stem, G.cyl, mat(0x5a8a34), [0, 0.13, 0], [0.035, 0.3, 0.035]);
    const leaves = [0, 1, 2].map((i) => { const l = joint(stem, [0, 0.27, 0], [0, i * 2.09, 0]); part(l, G.ball, mat(0x4fae48, { roughness: 0.5 }), [0, 0.06, 0.24], [0.13, 0.035, 0.28], [-0.35, 0, 0]); return l; });
    const bloom = joint(stem, [0, 0.36, 0]); for (let i = 0; i < 6; i++) part(bloom, G.ball, mat(0xff9ac8, { roughness: 0.5 }), [sin(i * 1.047) * 0.11, 0, Math.cos(i * 1.047) * 0.11], [0.075, 0.045, 0.075]); part(bloom, G.ball, glow(0xffe07a, 1.2), [0, 0.03, 0], 0.07);
    const arms = [-1, 1].map((s) => { const a = joint(body, [s * 0.44, -0.04, 0.05], [0, 0, s * 0.8]); part(a, G.ball, mat(0x4fae48), [s * 0.08, -0.08, 0], [0.07, 0.2, 0.05]); return a; });
    return { root, height: 1.6, animate: hopper(root, body, feet, (t, s) => { blink(t); stem.rotation.z = sin(t * 2) * 0.13; leaves.forEach((l, i) => (l.rotation.x = sin(t * 2.4 + i) * 0.14)); bloom.rotation.y = t * 0.5; arms.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * (0.8 + (s.dance || 0) * (1.2 + sin(t * 9) * 0.4)))); }) };
  },
  gear() {
    const brass = mat(0xc8924a, { metalness: 0.8, roughness: 0.32 }), steel = mat(0x5f7080, { metalness: 0.8, roughness: 0.35 });
    const root = new THREE.Group(), body = joint(root, [0, 0.66, 0]); body.userData.y = 0.66;
    part(body, G.ball, brass, [0, 0, 0], [0.5, 0.44, 0.48]); part(body, G.torus, steel, [0, -0.02, 0], [0.5, 0.49, 0.32], [1.57, 0, 0]);
    part(body, G.cyl, steel, [0, 0.07, 0.4], [0.25, 0.14, 0.25], [1.57, 0, 0]);
    const lens = part(body, G.ball, glow(0x5ae0ff, 1.7), [0, 0.07, 0.45], [0.18, 0.18, 0.1]); part(body, G.ball, mat(0x0a1a28), [0, 0.07, 0.53], [0.07, 0.07, 0.04]);
    const cog = joint(body, [0, 0.12, -0.48]); part(cog, G.cyl, brass, [0, 0, 0], [0.24, 0.08, 0.24], [1.57, 0, 0]); for (let i = 0; i < 8; i++) part(cog, G.box, brass, [sin(i * 0.785) * 0.27, Math.cos(i * 0.785) * 0.27, 0], [0.09, 0.12, 0.08], [0, 0, -i * 0.785]);
    part(body, G.cyl, steel, [0.22, 0.46, -0.08], [0.05, 0.3, 0.05]); const lamp = part(body, G.ball, glow(0xffb040, 2.4), [0.22, 0.64, -0.08], 0.075);
    const legs = [-1, 1].flatMap((s) => [0, 1, 2].map((i) => { const l = joint(root, [s * 0.36, 0.52, 0.24 - i * 0.24], [0, s * (0.5 - i * 0.5), 0]); part(l, G.cyl, steel, [s * 0.13, 0.03, 0], [0.04, 0.32, 0.04], [0, 0, s * -1.1]); part(l, G.cone, brass, [s * 0.32, -0.25, 0], [0.055, 0.54, 0.055], [Math.PI, 0, s * 0.18]); l.userData.i = i + (s > 0 ? 3 : 0); return l; }));
    const claws = [-1, 1].map((s) => { const c = joint(root, [s * 0.45, 0.6, 0.38]); part(c, G.ball, brass, [0, 0, 0.12], [0.13, 0.12, 0.18]); part(c, G.cone4, steel, [0.05, 0, 0.36], [0.05, 0.22, 0.04], [1.57, 0, 0.15]); part(c, G.cone4, steel, [-0.05, 0, 0.36], [0.05, 0.22, 0.04], [1.57, 0, -0.15]); return c; });
    const hop = hopper(root, body, [], null);
    return { root, height: 1.35, animate: (t, s) => { hop(t, s); cog.rotation.z = t * 2; lamp.scale.setScalar(0.075 + sin(t * 5) * 0.012); lens.scale.y = sin(t * 0.8) > 0.985 ? 0.02 : 0.18; legs.forEach((l) => { l.rotation.z = sin(t * 14 + l.userData.i * 2.1) * 0.24 * ((s.walk || 0) + (s.dance || 0)); }); claws.forEach((c, i) => { c.position.y = 0.6 + (s.dance || 0) * 0.5 * abs(sin(t * 6 + i)); c.rotation.x = sin(t * 2 + i) * 0.15 - (s.dance || 0) * 0.8; }); } };
  },
  nova() {
    const { root, body, feet, skin } = legendBase(0x3a3f9a, 0x2a2c70);
    part(body, G.ball, skin, [0, 0, 0], [0.47, 0.5, 0.46]); part(body, G.ball, mat(0xffe2b0), [0, -0.12, 0.15], [0.33, 0.35, 0.34]);
    part(body, G.ball, skin, [0, 0.02, 0.42], [0.2, 0.13, 0.15]);
    for (const s of [-1, 1]) { part(body, G.cone, mat(0xffd070, { metalness: 0.5, roughness: 0.3 }), [s * 0.24, 0.55, -0.1], [0.07, 0.38, 0.07], [-0.5, 0, s * -0.3]); part(body, G.ball, mat(0x14163a), [s * 0.07, 0.07, 0.55], 0.018); }
    const blink = eyes(body, 0.18, 0.4, 0.2, 0.12, { iris: 0xffb0f0 });
    const wings = [-1, 1].map((s) => { const w = joint(body, [s * 0.36, 0.16, -0.3], [0, s * -0.5, 0]); const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.75, 0.6); sh.lineTo(0.68, 0.14); sh.lineTo(0.5, 0.16); sh.lineTo(0.42, -0.16); sh.lineTo(0.24, -0.04); sh.closePath(); const m = part(w, new THREE.ShapeGeometry(sh), mat(0x8a6aff, { side: THREE.DoubleSide, emissive: 0x6a3aff, emissiveIntensity: 0.5 }), [0, 0, 0], [s, 1, 1]); void m; return w; });
    const tail = joint(root, [0, 0.4, -0.36], [-1.2, 0, 0]); for (let i = 0; i < 4; i++) part(tail, G.ball, skin, [0, i * 0.15, 0], [0.15 - i * 0.028, 0.14, 0.15 - i * 0.028]); part(tail, G.low, glow(0xffe07a, 2.2), [0, 0.64, 0], 0.12);
    for (let i = 0; i < 7; i++) part(body, G.low, glow(0xbfc8ff, 2), [sin(i * 2.4) * 0.44, 0.3 - i * 0.08, -0.2 - Math.cos(i * 1.7) * 0.17], 0.022);
    return { root, height: 1.4, animate: hopper(root, body, feet, (t, s) => { blink(t); const f = sin(t * (5 + 8 * ((s.walk || 0) + (s.dance || 0)))) * 0.45; wings[0].rotation.y = 0.5 + f; wings[1].rotation.y = -0.5 - f; tail.rotation.z = sin(t * 2.2) * 0.4; }) };
  },
};

// ---------- monsters ----------
function biped(root, body, arms, legs, o = {}) {
  return (t, s) => {
    const w = s.walk || 0, a = s.attack || 0, swing = sin(Math.min(1, a) * Math.PI);
    body.position.y = body.userData.y + sin(t * 2.2) * 0.03 + abs(sin(t * 8)) * 0.07 * w;
    body.rotation.x = swing * 0.35 + 0.08 * w;
    arms.forEach((m, i) => { m.rotation.x = sin(t * 8 + i * Math.PI) * 0.7 * w - (i ? 1 : o.both ? 1 : 0.25) * swing * 2.1 + sin(t * 2 + i) * 0.06; });
    legs.forEach((l, i) => (l.rotation.x = sin(t * 8 + i * Math.PI + Math.PI) * 0.65 * w));
    o.extra?.(t, s);
  };
}
export const MONSTERS = {
  minion() { return soldier(false); },
  caster() { return soldier(true); },
  krug() { return stoneGolem(0x7a7266, 0xffb040, 1.9, true); },
  golem() { return stoneGolem(0x5a7a88, 0x6affe0, 2.1, false); },
  treant() {
    const root = new THREE.Group(), bark = mat(0x6a4a30, { flatShading: true, roughness: 1 }), body = joint(root, [0, 1, 0]); body.userData.y = 1;
    part(body, displace(new THREE.CylinderGeometry(0.42, 0.5, 1.2, 9, 5), 0.1, 3), bark, [0, 0, 0]); part(body, rocky(4), mat(0x4f9a48, { flatShading: true }), [0, 0.95, 0], [0.8, 0.6, 0.75]); part(body, rocky(6), mat(0x76b04a, { flatShading: true }), [0.35, 1.25, 0.1], 0.42);
    for (const s of [-1, 1]) part(body, G.ball, glow(0xffe07a, 2.6), [s * 0.16, 0.15, 0.42], [0.07, 0.045, 0.05]);
    const arms = [-1, 1].map((s) => { const a = joint(body, [s * 0.5, 0.25, 0]); part(a, displace(new THREE.CylinderGeometry(0.1, 0.17, 1, 7, 4), 0.05, 5), bark, [s * 0.1, -0.45, 0.05], 1, [0, 0, s * 0.2]); part(a, rocky(2), bark, [s * 0.2, -1, 0.1], 0.23); return a; });
    const legs = [-1, 1].map((s) => { const l = joint(root, [s * 0.25, 0.48, 0]); part(l, displace(new THREE.CylinderGeometry(0.16, 0.25, 0.5, 7, 2), 0.05, 5), bark, [0, -0.24, 0]); return l; });
    return { root, height: 2.4, animate: biped(root, body, arms, legs, { both: true }) };
  },
  wolf() { return beast(0x46566c, 0x2c3648, 0x9af0ff, 1); },
  raptor() {
    const root = new THREE.Group(), red = mat(0xb8402c, { roughness: 0.8 }), body = joint(root, [0, 0.95, 0]); body.userData.y = 0.95;
    part(body, G.ball, red, [0, 0, 0], [0.42, 0.42, 0.62]); part(body, G.ball, mat(0xf0c890), [0, -0.1, 0.15], [0.3, 0.3, 0.42]);
    const head = joint(body, [0, 0.42, 0.42]); part(head, G.ball, red, [0, 0.12, 0.02], [0.27, 0.27, 0.3]); part(head, G.cone4, mat(0xf0a840, { roughness: 0.4 }), [0, 0.06, 0.4], [0.13, 0.42, 0.11], [1.75, 0, 0]);
    for (const s of [-1, 1]) part(head, G.ball, glow(0xffe060, 2), [s * 0.19, 0.17, 0.17], 0.055); for (let i = 0; i < 4; i++) part(head, G.cone4, glow(0xff8a3a, 0.8), [0, 0.34 - i * 0.05, 0.05 - i * 0.12], [0.05, 0.36, 0.05], [-0.5 - i * 0.25, 0, 0]);
    const wings = [-1, 1].map((s) => { const w = joint(body, [s * 0.36, 0.08, 0]); for (let i = 0; i < 4; i++) part(w, G.ball, i % 2 ? red : mat(0x5a241c), [s * 0.14, -0.05 - i * 0.05, -0.1 - i * 0.15], [0.06, 0.13, 0.34], [0.3, s * 0.2, 0]); return w; });
    const tail = joint(body, [0, 0.05, -0.5]); for (let i = -1; i <= 1; i++) part(tail, G.ball, i ? red : mat(0xf0a840), [i * 0.13, 0.08, -0.3], [0.07, 0.04, 0.4], [0.35, i * -0.3, 0]);
    const legs = [-1, 1].map((s) => { const l = joint(root, [s * 0.2, 0.62, 0]); part(l, G.cyl, mat(0xd89030), [0, -0.3, 0], [0.05, 0.6, 0.05]); part(l, G.cone4, mat(0xd89030), [0, -0.57, 0.12], [0.1, 0.3, 0.06], [1.57, 0, 0]); return l; });
    return { root, height: 1.9, animate: (t, s) => { const w = s.walk || 0, a = sin(Math.min(1, s.attack || 0) * Math.PI); body.position.y = 0.95 + sin(t * 3) * 0.03 + abs(sin(t * 9)) * 0.08 * w; head.rotation.x = sin(t * 9) * 0.12 * w + a * 0.9; head.position.z = 0.42 + a * 0.25; wings.forEach((g, i) => (g.rotation.z = (i ? 1 : -1) * (0.15 + a * 1 + abs(sin(t * 9)) * 0.4 * w))); tail.rotation.y = sin(t * 2) * 0.2; legs.forEach((l, i) => (l.rotation.x = sin(t * 9 + i * 3.14) * 0.8 * w)); } };
  },
  dragon() {
    const root = new THREE.Group(), hide = mat(0x9a2a20, { flatShading: true, roughness: 0.6 }), dark = mat(0x3a1414, { flatShading: true }), belly = mat(0xf0a850, { roughness: 0.6, emissive: 0xff5a10, emissiveIntensity: 0.35 }), horn = mat(0x2a2024, { roughness: 0.3 });
    const body = joint(root, [0, 1.7, 0]);
    part(body, rocky(2), hide, [0, 0, 0], [0.75, 0.7, 1.05]); part(body, G.ball, belly, [0, -0.2, 0.18], [0.55, 0.52, 0.85]);
    const neck = []; let p = joint(body, [0, 0.28, 0.75], [-0.5, 0, 0]);
    for (let i = 0; i < 5; i++) { part(p, rocky(i + 11), hide, [0, 0, 0.12], [0.42 - i * 0.045, 0.4 - i * 0.045, 0.34]); part(p, G.cone4, horn, [0, 0.38 - i * 0.03, 0.05], [0.08, 0.32, 0.08], [-0.6, 0, 0]); neck.push(p); if (i < 4) p = joint(p, [0, 0.03, 0.34], [0.05 + i * 0.09, 0, 0]); }
    const head = joint(p, [0, 0.05, 0.36], [0.35, 0, 0]); part(head, rocky(21), hide, [0, 0.05, 0.08], [0.36, 0.28, 0.42]); part(head, G.box, hide, [0, 0, 0.5], [0.36, 0.18, 0.5]); const jaw = joint(head, [0, -0.12, 0.15]); part(jaw, G.box, dark, [0, -0.03, 0.3], [0.32, 0.09, 0.52]); part(jaw, G.ball, glow(0xff7a1a, 3), [0, 0.05, 0.08], [0.13, 0.06, 0.18]);
    for (const s of [-1, 1]) { part(head, G.cone, horn, [s * 0.22, 0.32, -0.2], [0.08, 0.62, 0.08], [-1, 0, s * -0.25]); part(head, G.ball, glow(0xffe040, 3), [s * 0.26, 0.13, 0.26], [0.05, 0.055, 0.09]); }
    const wings = [-1, 1].map((s) => { const w = joint(body, [s * 0.5, 0.42, -0.05]), sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.9, 0.95); sh.lineTo(2.3, 0.5); sh.lineTo(1.9, -0.05); sh.lineTo(1.55, -0.45); sh.lineTo(1.2, -0.12); sh.lineTo(0.8, -0.6); sh.lineTo(0.45, -0.25); sh.lineTo(0, -0.5); sh.closePath(); part(w, new THREE.ShapeGeometry(sh), mat(0x8a2e1c, { side: THREE.DoubleSide, emissive: 0x7a1c06, emissiveIntensity: 0.3, flatShading: true }), [0, 0, 0], [s, 1, 1], [-1.1, 0, 0]); for (const [ex, ey] of [[2.25, 0.48], [1.55, -0.42], [0.8, -0.56]]) { const rib = joint(w, [0, 0, 0], [-1.1, 0, 0]), from = [0.9, 0.95], l = Math.hypot(ex - from[0], ey - from[1]); part(rib, G.cyl, dark, [s * (ex + from[0]) / 2, (ey + from[1]) / 2, 0.02], [0.035, l, 0.035], [0, 0, s * (Math.atan2(ey - from[1], ex - from[0]) - Math.PI / 2)]); } part(w, G.cyl, dark, [s * 0.45, 0.23, -0.42], [0.07, 1.32, 0.07], [-1.05, 0, s * -0.8]); return w; });
    const tail = []; p = joint(body, [0, 0, -0.85]); for (let i = 0; i < 7; i++) { part(p, rocky(i + 31), hide, [0, 0, -0.14], [0.36 - i * 0.045, 0.32 - i * 0.04, 0.3]); tail.push(p); if (i < 6) p = joint(p, [0, 0, -0.32]); } part(p, G.cone4, glow(0xff7a1a, 1.6), [0, 0, -0.45], [0.16, 0.42, 0.06], [-1.57, 0, 0]);
    const legs = [-1, 1].flatMap((s) => [0.5, -0.5].map((z) => { const l = joint(body, [s * 0.52, -0.42, z]); part(l, G.ball, hide, [0, -0.18, 0], [0.22, 0.4, 0.26]); part(l, G.cone4, horn, [0, -0.6, 0.14], [0.12, 0.3, 0.1], [1.9, 0, 0]); return l; }));
    return { root, height: 3.2, flying: true, animate: (t, s) => { const a = sin(Math.min(1, s.attack || 0) * Math.PI); body.position.y = 1.75 + sin(t * 2.2) * 0.18; body.rotation.x = -0.08 + a * 0.2; wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (sin(t * 4.4) * 0.5 + 0.1))); neck.forEach((n, i) => { n.rotation.y = sin(t * 1.3 - i * 0.4) * 0.08; n.rotation.x = (i ? 0.05 + i * 0.09 : -0.5) + a * 0.13; }); jaw.rotation.x = 0.15 + a * 0.6 + sin(t * 2) * 0.05; tail.forEach((n, i) => (n.rotation.y = sin(t * 2 - i * 0.6) * 0.2)); legs.forEach((l) => (l.rotation.x = 0.35 + sin(t * 2.2) * 0.06)); } };
  },
  herald() {
    const root = new THREE.Group(), shell = mat(0x4a2f6a, { flatShading: true, roughness: 0.4, metalness: 0.2 }), flesh = mat(0x7a5a94, { flatShading: true }), eye = glow(0xe070ff, 2.6);
    const body = joint(root, [0, 1.35, 0]); body.userData.y = 1.35;
    part(body, rocky(5), flesh, [0, 0, 0], [0.95, 0.8, 1.1]); part(body, rocky(9), shell, [0, 0.35, -0.12], [1.15, 0.7, 1.25]);
    for (let i = 0; i < 9; i++) { const a = i * 0.7; part(body, G.cone4, shell, [sin(a) * 0.75, 0.85 - (i % 3) * 0.1, Math.cos(a) * 0.72 - 0.2], [0.16, 0.7, 0.16], [Math.cos(a) * 0.5 - 0.2, 0, -sin(a) * 0.5]); }
    part(body, G.ball, mat(0x1a0c26), [0, 0.1, 0.88], [0.52, 0.42, 0.3]); const big = part(body, G.ball, eye, [0, 0.1, 1.04], [0.32, 0.27, 0.18]); part(body, G.ball, mat(0x0a0412), [0, 0.1, 1.2], [0.09, 0.2, 0.05]);
    const arms = [-1, 1].map((s) => { const a = joint(body, [s * 0.95, 0.05, 0.35]); part(a, rocky(s + 13), shell, [s * 0.12, -0.25, 0.08], [0.36, 0.5, 0.36]); part(a, rocky(s + 17), flesh, [s * 0.15, -0.85, 0.25], [0.34, 0.42, 0.36]); for (let i = -1; i <= 1; i++) part(a, G.cone4, mat(0x1a0c26), [s * 0.15 + i * 0.15, -1.18, 0.42], [0.08, 0.36, 0.08], [2.6, 0, 0]); return a; });
    const legs = [-1, 1].map((s) => { const l = joint(root, [s * 0.5, 0.75, -0.45]); part(l, rocky(s + 23), shell, [0, -0.35, 0], [0.34, 0.45, 0.36]); return l; });
    return { root, height: 2.9, animate: biped(root, body, arms, legs, { both: true, extra: (t) => { big.scale.set(0.32 + sin(t * 3) * 0.015, sin(t * 0.7) > 0.98 ? 0.03 : 0.27, 0.18); } }) };
  },
};
function soldier(caster) {
  const root = new THREE.Group(), cloth = mat(caster ? 0x5a4a9a : 0x9a3a34, { roughness: 0.9 }), steel = mat(0x8a94a0, { metalness: 0.6, roughness: 0.4 }), body = joint(root, [0, 0.62, 0]); body.userData.y = 0.62;
  part(body, G.ball, cloth, [0, 0, 0], [0.32, 0.36, 0.28]); part(body, G.cone, cloth, [0, -0.2, 0], [0.38, 0.5, 0.36]);
  if (caster) { part(body, G.cone, cloth, [0, 0.6, -0.03], [0.32, 0.66, 0.32], [-0.12, 0, 0]); part(body, G.ball, mat(0x140e24), [0, 0.38, 0.1], [0.23, 0.22, 0.2]); }
  else { part(body, G.ball, steel, [0, 0.42, 0], [0.27, 0.28, 0.27]); part(body, G.box, mat(0x140e14), [0, 0.4, 0.22], [0.36, 0.09, 0.12]); part(body, G.box, mat(0xd8a040), [0, 0.72, -0.03], [0.05, 0.22, 0.32]); for (const s of [-1, 1]) part(body, G.ball, steel, [s * 0.34, 0.17, 0], [0.16, 0.13, 0.16]); }
  for (const s of [-1, 1]) part(body, G.ball, glow(caster ? 0x9ad0ff : 0xff6a3a, 2.6), [s * 0.09, 0.4, 0.27], [0.045, 0.03, 0.03]);
  const arms = [-1, 1].map((s) => { const a = joint(body, [s * 0.36, 0.12, 0]); part(a, G.ball, cloth, [0, -0.16, 0.03], [0.1, 0.21, 0.1]); part(a, G.ball, steel, [0, -0.33, 0.06], 0.09); return a; });
  if (caster) { part(arms[1], G.cyl, mat(0x6a4a30), [0, -0.2, 0.14], [0.03, 1.2, 0.03]); part(arms[1], G.low, glow(0x7ab8ff, 2.6), [0, 0.46, 0.14], 0.13); }
  else { part(arms[1], G.box, steel, [0, -0.18, 0.38], [0.05, 0.13, 0.75], [-0.35, 0, 0]); part(arms[0], G.cyl, mat(0xb84038), [0, -0.2, 0.17], [0.27, 0.06, 0.27], [1.57, 0, 0]); part(arms[0], G.ball, mat(0xd8a040, { metalness: 0.6 }), [0, -0.2, 0.21], [0.09, 0.09, 0.05]); }
  const legs = [-1, 1].map((s) => { const l = joint(root, [s * 0.14, 0.32, 0]); part(l, G.ball, mat(0x3a2a24), [0, -0.2, 0.04], [0.11, 0.13, 0.16]); return l; });
  return { root, height: 1.35, animate: biped(root, body, arms, legs) };
}
function stoneGolem(color, light, h, moss) {
  const root = new THREE.Group(), st = mat(color, { flatShading: true, roughness: 0.95 }), body = joint(root, [0, 1.02, 0]); body.userData.y = 1.02;
  part(body, rocky(1), st, [0, 0, 0], [0.62, 0.55, 0.48]); part(body, rocky(7), st, [0, 0.52, 0.1], [0.3, 0.28, 0.3]);
  for (const s of [-1, 1]) { part(body, G.ball, glow(light, 3), [s * 0.12, 0.54, 0.36], [0.06, 0.04, 0.04]); part(body, rocky(s + 4), st, [s * 0.6, 0.27, 0], [0.32, 0.29, 0.31]); }
  part(body, G.low, glow(light, 2.2), [0, 0.02, 0.44], [0.13, 0.18, 0.09]);
  if (moss) { part(body, rocky(6), mat(0x5a8a40, { flatShading: true, roughness: 1 }), [0.12, 0.42, -0.22], [0.42, 0.2, 0.33]); }
  else for (const [x, y] of [[-0.3, 0.72], [0.38, 0.62], [0.02, 0.76]]) part(body, G.cone4, mat(0x9affe8, { emissive: light, emissiveIntensity: 0.9, roughness: 0.1 }), [x, y, -0.2], [0.11, 0.5, 0.11], [-0.3, 0, -x]);
  const arms = [-1, 1].map((s) => { const a = joint(body, [s * 0.68, 0.16, 0]); part(a, rocky(s + 2), st, [s * 0.05, -0.3, 0.03], [0.2, 0.3, 0.2]); part(a, rocky(s + 9), st, [s * 0.08, -0.74, 0.1], [0.3, 0.31, 0.32]); return a; });
  const legs = [-1, 1].map((s) => { const l = joint(root, [s * 0.28, 0.6, 0]); part(l, rocky(s + 12), st, [0, -0.32, 0.03], [0.23, 0.34, 0.26]); return l; });
  return { root, height: h, animate: biped(root, body, arms, legs) };
}
function beast(color, dark, light, s0) {
  const root = new THREE.Group(), fur = mat(color, { flatShading: true, roughness: 0.95 }), drk = mat(dark, { flatShading: true }), body = joint(root, [0, 0.86, 0]);
  part(body, rocky(3), fur, [0, 0.05, 0.32], [0.42, 0.45, 0.5]); part(body, rocky(5), fur, [0, -0.02, -0.35], [0.33, 0.35, 0.55]);
  for (let i = 0; i < 7; i++) part(body, G.cone4, drk, [sin(i * 2) * 0.1, 0.4 - i * 0.03, 0.55 - i * 0.2], [0.1, 0.42, 0.1], [-1.1, 0, 0]);
  const head = joint(body, [0, 0.24, 0.78]); part(head, rocky(8), fur, [0, 0.05, 0.05], [0.28, 0.26, 0.3]); part(head, G.box, fur, [0, -0.03, 0.36], [0.2, 0.15, 0.36]); part(head, G.ball, mat(0x101018), [0, 0.03, 0.55], 0.045);
  const jaw = joint(head, [0, -0.1, 0.18]); part(jaw, G.box, drk, [0, -0.02, 0.15], [0.17, 0.05, 0.32]); for (const s of [-1, 1]) { part(jaw, G.cone4, mat(0xf4f0e4), [s * 0.07, 0.05, 0.28], [0.022, 0.1, 0.022]); part(head, G.ball, glow(light, 3.4), [s * 0.15, 0.1, 0.24], [0.045, 0.032, 0.05]); part(head, G.cone4, drk, [s * 0.18, 0.33, -0.05], [0.085, 0.3, 0.05], [-0.25, 0, s * -0.2]); }
  const tail = joint(body, [0, 0.1, -0.85], [0.5, 0, 0]); part(tail, G.ball, drk, [0, 0, -0.3], [0.12, 0.12, 0.42]);
  const legs = [[-1, 0.42], [1, 0.42], [-1, -0.55], [1, -0.55]].map(([s, z]) => { const l = joint(body, [s * 0.24, -0.15, z]); part(l, G.ball, fur, [0, -0.16, 0], [0.13, 0.28, 0.17]); part(l, G.cyl, drk, [0, -0.46, 0.02], [0.06, 0.42, 0.06]); part(l, G.ball, drk, [0, -0.67, 0.07], [0.1, 0.06, 0.14]); return l; });
  root.scale.setScalar(s0);
  return { root, height: 1.6, animate: (t, s) => { const w = s.walk || 0, a = sin(Math.min(1, s.attack || 0) * Math.PI); body.position.y = 0.86 + sin(t * 2.6) * 0.02 + abs(sin(t * 9)) * 0.1 * w; body.position.z = a * 0.35; body.rotation.x = sin(t * 9) * 0.1 * w - a * 0.22; head.rotation.x = sin(t * 1.6) * 0.07 + a * 0.3; jaw.rotation.x = 0.1 + a * 0.7; tail.rotation.y = sin(t * 3) * 0.35; legs.forEach((l, i) => (l.rotation.x = sin(t * 9 + (i % 3 ? 3.14 : 0)) * 0.75 * w)); } };
}
