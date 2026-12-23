// The floating island: procedural terrain, hex board, bench and four themes.
import { THREE } from "./stage.mjs";
import { mergeGeometries } from "../../tmp/3d/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js";

export const THEMES = {
  verdant: {
    name: "翡翠林境", sun: 0xfff0c8, sunPower: 2.7, hemi: [0xbfe6ff, 0x3c5a3a, 1.25], rim: 0x9fe0ff,
    fog: 0x16323c, ground: 0x5d8a4a, ground2: 0x3f6d3f, rock: 0x5d6a6c, stone: 0x8f9a95, tile: 0x7f8f88, tileFoe: 0x74838a, trim: 0xc9a45c,
    glow: 0x6ff0d0, abyss: [0x0c2f3b, 0x3f8f96, 0xd8fff0], particle: "leaf", particleColor: 0xc8ff9a,
  },
  frost: {
    name: "霜月神殿", sun: 0xd8e8ff, sunPower: 2.1, hemi: [0xbcd8ff, 0x33507a, 1.35], rim: 0xb8a8ff,
    fog: 0x14233f, ground: 0xb4cbde, ground2: 0x86a8c8, rock: 0x4d627e, stone: 0x8298b4, tile: 0x6b86a8, tileFoe: 0x6a74a0, trim: 0xb8d4ee,
    glow: 0x7fd4ff, abyss: [0x0a1733, 0x2f5f9a, 0xa8f0ff], particle: "snow", particleColor: 0xffffff,
  },
  ember: {
    name: "熔心锻炉", sun: 0xffe2c4, sunPower: 2.3, hemi: [0xffd8c4, 0x5a2c22, 1.05], rim: 0xff7a3a,
    fog: 0x2a100c, ground: 0x4a3a38, ground2: 0x2e2424, rock: 0x372a2c, stone: 0x625a5c, tile: 0x68605f, tileFoe: 0x64545a, trim: 0xe09a48,
    glow: 0xff8a3a, abyss: [0x2a0803, 0xc23a0c, 0xffd070], particle: "ember", particleColor: 0xff9a4a,
  },
  astral: {
    name: "星穹剧场", sun: 0xe8d8ff, sunPower: 2.3, hemi: [0xb8a8ff, 0x2a1c58, 1.3], rim: 0xff9af0,
    fog: 0x120c2c, ground: 0x454278, ground2: 0x2f2c58, rock: 0x322a5a, stone: 0x76749c, tile: 0x67688e, tileFoe: 0x72607f, trim: 0xe8c878,
    glow: 0xc79aff, abyss: [0x07051c, 0x4a2a9a, 0xff9ae8], particle: "star", particleColor: 0xe8d8ff,
  },
};

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const range = (a, b) => a + rnd() * (b - a);
const hash = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), f = (t) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi), L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash(xi + i, yi + j, zi + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
export function displace(geo, amount, freq = 1, offset = 0) {
  const p = geo.attributes.position, n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i);
    const l = n.length() || 1, d = (noise3(n.x * freq + offset, n.y * freq, n.z * freq) - 0.5) * 2 * amount;
    p.setXYZ(i, n.x + (n.x / l) * d, n.y + (n.y / l) * d, n.z + (n.z / l) * d);
  }
  geo.computeVertexNormals();
  return geo;
}

function canvasTexture(size, draw, repeat = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}
// Greyscale stone: used as albedo multiplier and as bump map.
let stoneTex, grainTex;
function textures() {
  stoneTex ??= canvasTexture(512, (g, n) => {
    const img = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const a = noise3(x / 60, y / 60, 1) * 0.5 + noise3(x / 18, y / 18, 4) * 0.3 + noise3(x / 5, y / 5, 9) * 0.2;
      const v = 178 + a * 77, i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 34; i++) {
      let x = rnd() * n, y = rnd() * n, a = rnd() * 6.3;
      g.strokeStyle = `rgba(20,24,30,${0.12 + rnd() * 0.3})`;
      g.lineWidth = 0.8 + rnd() * 1.6;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 9; k++) { a += rnd() * 1.4 - 0.7; g.lineTo((x += Math.cos(a) * 15), (y += Math.sin(a) * 15)); }
      g.stroke();
    }
  });
  stoneTex.colorSpace = THREE.NoColorSpace;
  grainTex ??= canvasTexture(256, (g, n) => {
    g.fillStyle = "#bbb";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 5200; i++) { const v = 120 + rnd() * 135; g.fillStyle = `rgba(${v},${v},${v},.45)`; g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 2 + rnd() * 5); }
  }, 1);
  return { stoneTex, grainTex };
}

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
const glowMat = (color, power = 2.2) => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: power, roughness: 0.3 });

function outline(count = 72) {
  // Superellipse: roomy corners for scenery, slightly irregular shoreline.
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.62;
    const n = 1 + (noise3(c * 2.2 + 5, s * 2.2 + 5, 3) - 0.5) * 0.13;
    pts.push(new THREE.Vector2(Math.sign(c) * Math.abs(c) ** e * 13.4 * n, Math.sign(s) * Math.abs(s) ** e * 10.6 * n + 0.5));
  }
  return pts;
}
const SHORE = outline();

function islandGeometry(topY) {
  // Loft of shrinking outlines: flat lawn on top, jagged rock underneath.
  const rings = 11, n = SHORE.length, pos = [], idx = [];
  for (let k = 0; k < rings; k++) {
    const t = k / (rings - 1), s = k === 0 ? 1 : k === 1 ? 1.02 : (1 - t) ** 0.62 * 0.98 + 0.05;
    for (let i = 0; i < n; i++) {
      const p = SHORE[i], j = k > 1 ? (noise3(p.x * 0.5, k * 0.9, p.y * 0.5) - 0.5) * 2.6 : 0;
      const l = Math.hypot(p.x, p.y);
      pos.push(p.x * s + (p.x / l) * j, topY - (k === 0 ? 0 : 0.35 + (k - 1) * 0.95 + (k > 1 ? noise3(i * 0.4, k, 2) * 0.8 : 0)), p.y * s + (p.y / l) * j);
    }
  }
  for (let k = 0; k < rings - 1; k++) for (let i = 0; i < n; i++) {
    const a = k * n + i, b = k * n + ((i + 1) % n), c = a + n, d = b + n;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
function lawnGeometry(y) {
  const shape = new THREE.Shape(SHORE.map((p) => new THREE.Vector2(p.x, -p.y)));
  const g = new THREE.ShapeGeometry(shape, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}
function roundedSlab(w, d, h, r = 0.5, bevel = 0.08) {
  const s = new THREE.Shape(), x = w / 2 - bevel, y = d / 2 - bevel;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}
function hexPrism(r, h, bevel = 0.05) {
  const s = new THREE.Shape();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; s[i ? "lineTo" : "moveTo"](Math.cos(a) * (r - bevel), Math.sin(a) * (r - bevel)); }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  return g;
}
function hexRing(r, w) {
  const s = new THREE.Shape(), hole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    hole[i ? "lineTo" : "moveTo"](Math.cos(a) * (r - w), Math.sin(a) * (r - w));
  }
  s.closePath(); hole.closePath(); s.holes.push(hole);
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  return g;
}

const NOISE_GLSL = `
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }`;

export class World {
  constructor(stage) {
    this.stage = stage;
    this.group = null;
    this.time = 0;
    this.wind = { value: 0 };
    this.abyss = new THREE.Mesh(
      new THREE.PlaneGeometry(190, 150),
      new THREE.ShaderMaterial({
        depthWrite: false, fog: false,
        uniforms: { t: { value: 0 }, a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, heat: { value: 0 }, stars: { value: 0 } },
        vertexShader: "varying vec2 p; void main(){ p=(modelMatrix*vec4(position,1.)).xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: `uniform float t,heat,stars; uniform vec3 a,b,c; varying vec2 p; ${NOISE_GLSL}
          void main(){
            vec2 q=p*.045; float w=fbm(q+vec2(t*.012,-t*.008));
            float n=fbm(q*1.7+w*2.2+vec2(-t*.02,t*.011));
            vec3 col=mix(a,b,smoothstep(.28,.78,n));
            col=mix(col,c,pow(smoothstep(.52,.92,n+w*.18),2.5)*.65);
            if(heat>.5){ float v=abs(n-.5)*2.; col=mix(vec3(2.6,.75,.12),a*1.2,smoothstep(.02,.22,v)); col=mix(col,b*.55,smoothstep(.3,.8,w)*.35); }
            if(stars>.5){ vec2 g=floor(p*1.6); float s=h21(g); vec2 f=fract(p*1.6)-.5; col+=step(.975,s)*smoothstep(.16,.0,length(f))*vec3(1.6)*(.6+.4*sin(t*2.+s*90.)); }
            float r=length(p*vec2(.8,1.))/62.; col*=1.-smoothstep(.35,1.1,r)*.85;
            gl_FragColor=vec4(col,1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.abyss.rotation.x = -Math.PI / 2;
    this.abyss.position.y = -19;
    this.abyss.renderOrder = -10;
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(120, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, t: this.abyss.material.uniforms.t },
        vertexShader: "varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: `uniform vec3 a,b,c; uniform float t; varying vec3 d; ${NOISE_GLSL}
          void main(){ float h=clamp(d.y*1.6+.18,0.,1.); vec3 col=mix(b*.9,a*.8,pow(h,.6));
            vec2 q=d.xz/(abs(d.y)+.35)*1.6; col+=c*pow(fbm(q+t*.01),3.)*.55*(1.-h*.5);
            vec2 g=floor(q*26.); col+=step(.988,h21(g))*smoothstep(.3,.0,length(fract(q*26.)-.5))*.9*h;
            gl_FragColor=vec4(col,1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.sky.renderOrder = -11;
    stage.scene.add(this.sky, this.abyss);
  }
  setTheme(id) {
    if (!THEMES[id]) id = "verdant";
    if (this.theme === id) return;
    this.theme = id;
    const T = THEMES[id], S = this.stage;
    if (this.group) {
      S.scene.remove(this.group);
      this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); });
      S.grade.uniforms.flash.value = 0.55;
    }
    S.sun.color.set(T.sun); S.sun.intensity = T.sunPower;
    S.hemi.color.set(T.hemi[0]); S.hemi.groundColor.set(T.hemi[1]); S.hemi.intensity = T.hemi[2];
    S.rim.color.set(T.rim);
    S.scene.fog.color.set(T.fog);
    const u = this.abyss.material.uniforms, s = this.sky.material.uniforms;
    ["a", "b", "c"].forEach((k, i) => { u[k].value.set(T.abyss[i]); s[k].value.set(T.abyss[i]); });
    u.heat.value = id === "ember" ? 1 : 0;
    u.stars.value = id === "astral" ? 1 : 0;
    seed = 7;
    this.sway = [];
    this.spin = [];
    this.flames = [];
    this.falls = [];
    this.group = new THREE.Group();
    S.scene.add(this.group);
    this.buildIsland(T);
    this.buildBoard(T);
    this.decorate(id, T);
    this.group.traverse((o) => { if (o.isMesh && !o.userData.noShadow) { o.castShadow = o.userData.cast !== false; o.receiveShadow = true; } });
  }
  add(geo, mat, x = 0, y = 0, z = 0, o = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (o.rot) m.rotation.set(...o.rot);
    if (o.scale) typeof o.scale === "number" ? m.scale.setScalar(o.scale) : m.scale.set(...o.scale);
    if (o.cast === false) m.userData.cast = false;
    if (o.noShadow) m.userData.noShadow = true;
    (o.parent || this.group).add(m);
    return m;
  }

  buildIsland(T) {
    const { stoneTex: st, grainTex: gt } = textures();
    const lawn = lawnGeometry(-0.34), uv = lawn.attributes.uv, colors = [], c1 = new THREE.Color(T.ground), c2 = new THREE.Color(T.ground2), c = new THREE.Color();
    // Re-triangulate as a dense grid so vertex colours can paint soft patches.
    const grid = new THREE.PlaneGeometry(30, 26, 60, 52);
    grid.rotateX(-Math.PI / 2);
    const p = grid.attributes.position, inside = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + 0.5, a = Math.atan2(z - 0.5, x);
      const s = SHORE[((Math.round((a / (Math.PI * 2)) * SHORE.length) % SHORE.length) + SHORE.length) % SHORE.length];
      const edge = Math.hypot(s.x, s.y - 0.5) || 1, k = Math.hypot(x, z - 0.5) / edge;
      if (k > 0.985) { p.setX(i, (x / k) * 0.985); p.setZ(i, ((z - 0.5) / k) * 0.985 + 0.5); } else p.setZ(i, z);
      p.setY(i, -0.32 + (noise3(x * 0.5, 0, z * 0.5) - 0.5) * 0.16);
      const n = noise3(x * 0.35 + 9, 2, z * 0.35), near = Math.max(0, 1 - Math.max(Math.abs(x) - 7.2, Math.abs(z) - 6.6, 0) / 1.4);
      c.copy(c1).lerp(c2, Math.min(1, n * 0.9 + near * 0.35 + (k > 0.93 ? 0.35 : 0)));
      colors.push(c.r, c.g, c.b);
      inside.push(k);
    }
    grid.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    grid.computeVertexNormals();
    void uv;
    lawn.dispose();
    const grass = gt.clone(); grass.repeat.set(16, 14); grass.needsUpdate = true;
    this.add(grid, std(0xffffff, { vertexColors: true, map: grass, bumpMap: grass, bumpScale: 1.2, roughness: 0.95 }), 0, 0, 0, { cast: false });
    const rock = st.clone(); rock.needsUpdate = true;
    this.add(islandGeometry(-0.33), std(T.rock, { flatShading: true, roughness: 0.95 }), 0, 0, 0, { cast: false });
    // Smaller islets drifting around the arena.
    for (const [x, y, z, s] of [[-19, -3.4, -6, 1.5], [19.5, -4.5, -3, 1.8], [-17.5, -6, 9, 1.2], [18, -3, 9.5, 1.15], [-8, -6, -15.5, 1.3], [9, -5, -16, 1.6], [27, -9, -14, 3], [-28, -10, -15, 3.4]]) {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.userData = { y, o: x };
      this.add(displace(new THREE.CylinderGeometry(1.25, 0.18, 2, 9, 4), 0.35, 1.2, x), std(T.rock, { flatShading: true }), 0, -1, 0, { parent: g, cast: false });
      this.add(displace(new THREE.CylinderGeometry(1.32, 1.18, 0.28, 11, 1), 0.12, 1.1, x), std(T.ground, { flatShading: true }), 0, 0.05, 0, { parent: g, cast: false });
      g.scale.setScalar(s);
      this.group.add(g);
      this.sway.push({ o: g, bob: 0.4, speed: 0.4 + rnd() * 0.3, phase: rnd() * 6 });
    }
  }

  buildBoard(T) {
    const { stoneTex: st } = textures();
    const slabTex = st.clone(); slabTex.repeat.set(0.16, 0.16); slabTex.needsUpdate = true;
    const stone = std(T.stone, { map: slabTex, bumpMap: slabTex, bumpScale: 2.4, roughness: 0.82 });
    const trim = std(T.trim, { metalness: 0.75, roughness: 0.34 });
    const W = View.HEX, depth = W * 0.866 * 8 + 0.9;
    this.add(roundedSlab(W * 7.5 + 1.1, depth + 0.55, 0.36, 0.9), stone, 0, -0.42, 0);
    this.add(roundedSlab(W * 7.5 + 0.55, depth, 0.1, 0.75, 0.04), trim, 0, -0.1, 0, { cast: false });
    this.add(roundedSlab(W * 7.5 + 0.34, depth - 0.2, 0.1, 0.68, 0.04), std(new THREE.Color(T.stone).multiplyScalar(0.42), { map: slabTex }), 0, -0.085, 0, { cast: false });
    // Hex tiles.
    const cells = Hex.cells(), geo = hexPrism(W / Math.sqrt(3) - 0.035, 0.1);
    const tex = st.clone(); tex.repeat.set(0.33, 0.33); tex.needsUpdate = true;
    const tiles = (this.tiles = new THREE.InstancedMesh(geo, std(0xffffff, { map: tex, bumpMap: tex, bumpScale: 2, roughness: 0.72 }), cells.length));
    const m = new THREE.Matrix4(), col = new THREE.Color();
    this.cells = cells;
    this.base = cells.map((p) => {
      col.set(p.y >= 4 ? T.tile : T.tileFoe).multiplyScalar(0.92 + hash(p.x, p.y, 3) * 0.2);
      return col.clone();
    });
    cells.forEach((p, i) => {
      const w = View.world(p.x, p.y);
      m.makeTranslation(w.x, -0.06 + hash(p.x, p.y, 1) * 0.015, w.z);
      tiles.setMatrixAt(i, m);
      tiles.setColorAt(i, this.base[i]);
    });
    tiles.userData.cast = false;
    this.group.add(tiles);
    // Glowing outlines: idle rune light, drag targets, elemental ley lines.
    const ringGeo = hexRing(W / Math.sqrt(3) - 0.07, 0.055);
    this.outline = new THREE.InstancedMesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), cells.length);
    const fillGeo = hexPrism(W / Math.sqrt(3) - 0.1, 0.01, 0.001);
    this.fill = new THREE.InstancedMesh(fillGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), cells.length);
    cells.forEach((p, i) => {
      const w = View.world(p.x, p.y);
      m.makeTranslation(w.x, 0.075, w.z); this.outline.setMatrixAt(i, m);
      m.makeTranslation(w.x, 0.06, w.z); this.fill.setMatrixAt(i, m);
      this.outline.setColorAt(i, col.setRGB(0, 0, 0)); this.fill.setColorAt(i, col.setRGB(0, 0, 0));
    });
    this.outline.userData.noShadow = this.fill.userData.noShadow = true;
    this.cellGlow = cells.map((_, i) => ({ t: this.base[i].clone(), o: new THREE.Color(0, 0, 0), f: new THREE.Color(0, 0, 0) }));
    this.group.add(this.fill, this.outline);
    // Dividing line between the two halves.
    const half = this.add(new THREE.PlaneGeometry(W * 7.6, 0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color(T.glow).multiplyScalar(1.4), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 0.085, 0, { rot: [-Math.PI / 2, 0, 0], noShadow: true });
    this.half = half;
    // Bench.
    const bz = View.BENCH_Z, bw = View.BENCH_STEP * 9;
    this.add(roundedSlab(bw + 0.8, 2.15, 0.36, 0.45), stone, 0, -0.42, bz);
    this.add(roundedSlab(bw + 0.4, 1.8, 0.1, 0.34, 0.04), trim, 0, -0.1, bz, { cast: false });
    this.benchPads = [];
    for (let i = 0; i < 9; i++) {
      const b = View.bench(i);
      this.benchPads.push(this.add(roundedSlab(1.58, 1.58, 0.12, 0.2, 0.04), std(T.tile, { map: slabTex, bumpMap: slabTex, bumpScale: 2, roughness: 0.75, emissive: T.glow, emissiveIntensity: 0 }), b.x, -0.07, b.z, { cast: false }));
    }
    // Corner obelisks with floating crystals.
    for (const [x, z] of [[-7.75, -7.1], [7.75, -7.1], [-8.75, 5.6], [8.75, 5.6]]) {
      const g = new THREE.Group();
      g.position.set(x, -0.3, z);
      this.add(new THREE.CylinderGeometry(0.62, 0.8, 0.45, 6), stone, 0, 0.2, 0, { parent: g });
      this.add(new THREE.CylinderGeometry(0.4, 0.52, 0.95, 6), stone, 0, 0.85, 0, { parent: g });
      this.add(new THREE.CylinderGeometry(0.55, 0.42, 0.2, 6), trim, 0, 1.38, 0, { parent: g });
      const crystal = this.add(new THREE.OctahedronGeometry(0.3), glowMat(T.glow, 2), 0, 2.05, 0, { parent: g, scale: [1, 1.7, 1] });
      this.spin.push({ o: crystal, speed: 0.8, bob: 0.1, y: 2.05, phase: x + z });
      this.group.add(g);
    }
  }

  // Blend each cell's glow towards the requested highlight.
  updateCells(dt) {
    if (!this.outline) return;
    const k = Math.min(1, dt * 12), T = THEMES[this.theme], glow = new THREE.Color(T.glow), o = new THREE.Color(), f = new THREE.Color(), tint = new THREE.Color(), col = new THREE.Color();
    const pulse = 0.75 + 0.25 * Math.sin(this.time * 3.2);
    this.cells.forEach((p, i) => {
      const key = p.x + "," + p.y;
      o.copy(glow).multiplyScalar(p.y >= 4 ? 0.1 : 0.05); f.setRGB(0, 0, 0);
      if (this.dragging && p.y >= 4) { o.copy(glow).multiplyScalar(0.85 * pulse); f.copy(glow).multiplyScalar(0.05); }
      const ley = this.ley?.[key];
      if (ley) { o.set(ley.color).multiplyScalar(1.7 * pulse); f.set(ley.color).multiplyScalar(0.22 * pulse); }
      if (this.targeting) { o.set(this.targeting).multiplyScalar(0.5 * pulse); }
      if (this.area?.has(key)) { o.set(this.areaColor || 0xffb060).multiplyScalar(2.2); f.set(this.areaColor || 0xffb060).multiplyScalar(0.4); }
      if (this.hover === key) { o.setRGB(2.4, 2.1, 1.3); f.setRGB(0.42, 0.36, 0.18); }
      if (this.hideBoard) { o.multiplyScalar(0.0); f.multiplyScalar(0); }
      const c = this.cellGlow[i], want = tint.copy(this.base[i]);
      if (ley) want.lerp(col.set(ley.color), 0.62);
      if (this.hover === key) want.lerp(col.set(0xffe9b0), 0.5);
      if (this.area?.has(key)) want.lerp(col.set(this.areaColor || 0xffb060), 0.55);
      if (Math.abs(want.r - c.t.r) + Math.abs(want.g - c.t.g) + Math.abs(want.b - c.t.b) > 0.002) { c.t.lerp(want, k); this.tiles.setColorAt(i, c.t); this.tiles.instanceColor.needsUpdate = true; }
      c.o.lerp(o, k); c.f.lerp(f, k);
      this.outline.setColorAt(i, c.o); this.fill.setColorAt(i, c.f);
    });
    this.outline.instanceColor.needsUpdate = this.fill.instanceColor.needsUpdate = true;
    this.benchPads.forEach((b, i) => {
      const want = this.hover === "bench" + i ? 0.9 : this.dragging ? 0.22 * pulse : 0;
      b.material.emissiveIntensity += (want - b.material.emissiveIntensity) * k;
    });
  }

  // ---------- scenery ----------
  swayMaterial(color, o = {}) {
    const m = std(color, o), wind = this.wind;
    m.onBeforeCompile = (s) => {
      s.uniforms.wind = wind;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float wind;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n vec4 wp=modelMatrix*vec4(position,1.); float sw=sin(wind*1.3+wp.x*.7+wp.z*.5)*.05*max(0.,wp.y); transformed.x+=sw; transformed.z+=sw*.6;");
    };
    return m;
  }
  tree(x, z, s, trunk, leaves, o = {}) {
    const g = new THREE.Group();
    g.position.set(x, -0.35, z);
    g.rotation.y = rnd() * 6;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.12, 0.9, 0.05), new THREE.Vector3(-0.08, 1.7, 0.1), new THREE.Vector3(0.1, 2.5, 0)]);
    this.add(new THREE.TubeGeometry(curve, 8, 0.2, 7), trunk, 0, 0, 0, { parent: g });
    for (const [bx, by, bz, r] of o.blobs || [[0, 2.7, 0, 1.05], [0.75, 2.25, 0.25, 0.72], [-0.7, 2.35, -0.2, 0.78], [0.05, 2.3, -0.75, 0.68], [0, 2.1, 0.75, 0.62]])
      this.add(displace(new THREE.IcosahedronGeometry(r, 3), r * 0.3, 2.3 / r, x + bx), leaves[Math.floor(rnd() * leaves.length)], bx, by, bz, { parent: g });
    g.scale.setScalar(s);
    this.group.add(g);
    return g;
  }
  pine(x, z, s, trunk, needle, snow) {
    const g = new THREE.Group();
    g.position.set(x, -0.35, z);
    this.add(new THREE.CylinderGeometry(0.13, 0.2, 0.9, 6), trunk, 0, 0.45, 0, { parent: g });
    for (let i = 0; i < 4; i++) {
      const r = 1.05 - i * 0.23, y = 0.95 + i * 0.6;
      this.add(displace(new THREE.ConeGeometry(r, 1.05, 9, 3), 0.1, 3, i + x), needle, 0, y, 0, { parent: g, rot: [0, i, 0] });
      this.add(displace(new THREE.ConeGeometry(r * 0.8, 0.62, 9, 2), 0.08, 3, i + x), snow, 0, y + 0.27, 0, { parent: g, rot: [0, i, 0] });
    }
    g.scale.setScalar(s);
    this.group.add(g);
  }
  rock(x, z, s, mat, y = -0.3) {
    return this.add(displace(new THREE.IcosahedronGeometry(1, 1), 0.4, 1.3, x * 3 + z), mat, x, y, z, { rot: [rnd() * 3, rnd() * 3, 0], scale: [s, s * range(0.6, 0.95), s] });
  }
  crystalCluster(x, z, s, mat, n = 5) {
    const g = new THREE.Group();
    g.position.set(x, -0.35, z);
    for (let i = 0; i < n; i++) {
      const h = range(0.8, 2.2) * (i ? 0.75 : 1.25), a = (i / n) * 6.28;
      const geo = mergeGeometries([new THREE.CylinderGeometry(0.2, 0.26, h, 6).translate(0, h / 2, 0).toNonIndexed(), new THREE.ConeGeometry(0.2, 0.42, 6).translate(0, h + 0.21, 0).toNonIndexed()]);
      this.add(geo, mat, i ? Math.cos(a) * 0.38 : 0, 0, i ? Math.sin(a) * 0.38 : 0, { parent: g, rot: i ? [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] : [0, 0, 0.06] });
    }
    g.scale.setScalar(s);
    this.group.add(g);
  }
  pillar(x, z, h, mat, trim, broken = false) {
    const g = new THREE.Group();
    g.position.set(x, -0.35, z);
    this.add(roundedSlab(1, 1, 0.24, 0.1, 0.03), mat, 0, 0, 0, { parent: g });
    const shaft = new THREE.CylinderGeometry(0.31, 0.37, h, 12, 6);
    this.add(broken ? displace(shaft, 0.06, 4, x) : shaft, mat, 0, 0.24 + h / 2, 0, { parent: g });
    this.add(new THREE.TorusGeometry(0.37, 0.05, 6, 20), trim, 0, 0.36, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
    if (!broken) {
      this.add(roundedSlab(0.95, 0.95, 0.2, 0.1, 0.03), mat, 0, 0.24 + h, 0, { parent: g });
      this.add(new THREE.TorusGeometry(0.34, 0.05, 6, 20), trim, 0, 0.18 + h, 0, { parent: g, rot: [Math.PI / 2, 0, 0] });
    } else g.rotation.z = range(-0.08, 0.08);
    this.group.add(g);
    return g;
  }
  brazier(x, z, metal, color, y = -0.35) {
    this.add(new THREE.CylinderGeometry(0.09, 0.16, 1.15, 6), metal, x, y + 0.57, z);
    this.add(new THREE.CylinderGeometry(0.42, 0.2, 0.34, 8), metal, x, y + 1.3, z);
    this.add(new THREE.SphereGeometry(0.28, 8, 6), glowMat(color, 3.2), x, y + 1.42, z, { cast: false });
    this.flames.push({ x, y: y + 1.55, z, color });
  }
  tufts(count, color, h = 0.32) {
    // Crossed blades scattered over the free lawn.
    const blade = new THREE.ConeGeometry(0.045, h, 3, 1).translate(0, h / 2, 0), parts = [];
    for (let i = 0; i < 5; i++) { const g = blade.clone(), a = i * 1.26; g.rotateX(Math.cos(a) * 0.4); g.rotateZ(Math.sin(a) * 0.4); g.translate(Math.sin(a) * -0.05, 0, Math.cos(a) * 0.05); parts.push(g); }
    const mesh = new THREE.InstancedMesh(mergeGeometries(parts), this.swayMaterial(color, { roughness: 0.9 }), count), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const [x, z] = this.spot();
      m.compose(new THREE.Vector3(x, -0.32, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6), new THREE.Vector3().setScalar(range(0.6, 1.5)));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.setScalar(range(0.75, 1.25)));
    }
    mesh.userData.cast = false;
    this.group.add(mesh);
  }
  flowers(count, colors) {
    const mesh = new THREE.InstancedMesh(displace(new THREE.IcosahedronGeometry(0.085, 0), 0.02, 9), this.swayMaterial(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.08 }), count), m = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const [x, z] = this.spot(), s = range(0.7, 1.4);
      m.makeScale(s, s * 0.7, s).setPosition(x, -0.32 + range(0.1, 0.28), z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(colors[i % colors.length]));
    }
    mesh.userData.cast = false;
    this.group.add(mesh);
  }
  // Random free point on the island, outside board, bench and walkway.
  spot() {
    for (let i = 0; i < 60; i++) {
      const x = range(-12.6, 12.6), z = range(-9, 10.4);
      if (Math.abs(x) < 7.9 && z > -7.6 && z < 9) continue;
      const a = Math.atan2(z - 0.5, x), s = SHORE[((Math.round((a / 6.28318) * SHORE.length) % SHORE.length) + SHORE.length) % SHORE.length];
      if (Math.hypot(x, z - 0.5) < Math.hypot(s.x, s.y - 0.5) * 0.95) return [x, z];
    }
    return [10, 0];
  }
  waterfall(x, z, w, color, rotY) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { t: this.abyss.material.uniforms.t, c: { value: new THREE.Color(color) } },
      vertexShader: "varying vec2 v; void main(){ v=uv; vec3 p=position; float k=1.-uv.y; p.z+=k*k*2.4; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }",
      fragmentShader: `uniform float t; uniform vec3 c; varying vec2 v; ${NOISE_GLSL}
        void main(){ float n=fbm(vec2(v.x*7.,v.y*3.+t*1.6)); float e=smoothstep(0.,.18,v.x)*smoothstep(1.,.82,v.x);
          vec3 col=mix(c*.65,vec3(1.25),smoothstep(.42,.8,n)); gl_FragColor=vec4(col,e*(.45+n*.5)*smoothstep(0.,.55,v.y)); }`,
    });
    this.add(new THREE.PlaneGeometry(w, 11, 6, 14), mat, x, -5.8, z, { rot: [0, rotY, 0], noShadow: true });
    this.falls.push({ x, z });
  }
  lantern(x, y, z, color) {
    const m = this.add(new THREE.SphereGeometry(0.16, 10, 8), glowMat(color, 3), x, y, z, { cast: false });
    this.spin.push({ o: m, speed: 0, bob: 0.16, y, phase: x * 2 + z });
  }

  decorate(id, T) {
    const { stoneTex: st } = textures(), tex = st.clone(); tex.repeat.set(0.8, 0.8); tex.needsUpdate = true;
    const stone = std(T.stone, { map: tex, bumpMap: tex, bumpScale: 2 }), trim = std(T.trim, { metalness: 0.7, roughness: 0.35 });
    const rock = std(T.rock, { flatShading: true }), wood = std(0x5e4534, { flatShading: true });
    if (id === "verdant") {
      const leaves = [0x4f9a48, 0x3d8549, 0x76b04a].map((c) => this.swayMaterial(c, { roughness: 0.9 }));
      const pink = [0xe88aa8, 0xf2a7bd].map((c) => this.swayMaterial(c, { roughness: 0.9 }));
      for (const [x, z, s, p] of [[-10.7, -6.6, 1.25], [-9.1, -8.4, 1.0, 1], [-11.6, -3.4, 0.95], [10.9, -6.5, 1.3, 1], [9.2, -8.5, 1.05], [11.8, -3, 0.9], [-4.6, -9.2, 0.85], [4.9, -9.3, 0.8, 1], [11.9, 7.2, 0.95], [-11.9, 8, 0.85, 1]])
        this.tree(x, z, s, wood, p ? pink : leaves);
      for (const [x, z, h, b] of [[-10.2, 0.4, 1.5, 1], [10.4, 0.6, 2.3], [10.9, 3.3, 0.9, 1], [-2, -8.6, 1.7], [2, -8.6, 1.7]]) this.pillar(x, z, h, stone, trim, !!b);
      this.add(roundedSlab(5.2, 0.9, 0.3, 0.15, 0.05), stone, 0, 1.55, -8.6);
      for (const [x, z, s] of [[-12, 1.7, 0.7], [12.1, 5.1, 0.8], [-11, 6.2, 0.5], [7, -9, 0.6], [-6.8, -9.2, 0.7], [11.4, -0.8, 0.45]]) this.rock(x, z, s, rock);
      const cap = std(0xd8584a, { roughness: 0.6 }), stem = std(0xf0e2c8);
      for (const [x, z, s] of [[-9.5, -5.4, 0.55], [-9, -4.8, 0.36], [11.2, 2, 0.5], [9.4, -5.6, 0.45], [-11.4, 3.8, 0.5]]) {
        this.add(new THREE.CylinderGeometry(0.18, 0.26, 0.8, 8), stem, x, -0.35 + 0.4 * s, z, { scale: s });
        this.add(new THREE.SphereGeometry(0.6, 14, 8, 0, 6.3, 0, 1.6), cap, x, -0.4 + 0.75 * s, z, { scale: s });
      }
      this.tufts(420, 0x7fbf58); this.flowers(150, [0xffe27a, 0xff9ac0, 0xffffff, 0x9ad0ff]);
      this.waterfall(-13, -1.2, 2.2, 0x6fd0e8, -Math.PI / 2); this.waterfall(6.6, 11.2, 2.4, 0x6fd0e8, 0);
      for (const [x, y, z] of [[-9.6, 2.7, -6.2], [9.9, 3, -6], [-10.4, 2, 3], [10.8, 2.4, 1.6]]) this.lantern(x, y, z, 0xffd88a);
    } else if (id === "frost") {
      const needle = std(0x3c6a72, { flatShading: true }), snow = std(0xf0f8ff, { roughness: 0.7 });
      const ice = std(0x9fe0ff, { transparent: true, opacity: 0.86, roughness: 0.08, metalness: 0.1, emissive: 0x2a7ac8, emissiveIntensity: 0.55, flatShading: true });
      for (const [x, z, s] of [[-10.6, -6.8, 1.25], [-8.8, -8.6, 0.95], [-12, -4, 0.9], [11, -6.7, 1.3], [9, -8.7, 1], [12, -3.6, 0.85], [-11.8, 7.8, 0.95], [12, 7.4, 1], [-4.8, -9.3, 0.8], [5.2, -9.2, 0.85]]) this.pine(x, z, s, wood, needle, snow);
      for (const [x, z, s, n] of [[-10.6, 0.2, 1, 6], [10.7, 1.4, 1.15, 7], [-11.4, 4.2, 0.7, 5], [10.3, -4.4, 0.6, 4], [0, -9, 0.9, 7], [11.8, 4.6, 0.6, 4]]) this.crystalCluster(x, z, s, ice, n);
      for (const [x, z, h, b] of [[-2.6, -8.7, 2.1], [2.6, -8.7, 2.1], [-10, -3.4, 1.1, 1], [9.9, -1.6, 1.4, 1]]) this.pillar(x, z, h, stone, trim, !!b);
      for (const [x, z, s] of [[-12, 2, 0.8], [12.2, -0.6, 0.7], [-10.4, 6.4, 0.55], [6.9, -9, 0.6]]) { this.rock(x, z, s, rock); this.rock(x, z, s * 0.8, snow, s * 0.32); }
      this.tufts(160, 0xc8e4f0, 0.22);
      this.waterfall(-13, 1.4, 2, 0xb8e8ff, -Math.PI / 2); this.waterfall(13.1, -1.4, 1.8, 0xb8e8ff, Math.PI / 2);
      for (const [x, y, z] of [[-9.8, 2.5, -5.6], [10, 2.8, -5.4], [-10.6, 2.2, 5.6], [10.7, 2.2, 6]]) this.lantern(x, y, z, 0x9fe0ff);
    } else if (id === "ember") {
      const obsidian = std(0x241c24, { roughness: 0.25, metalness: 0.35, flatShading: true }), lava = glowMat(0xff5a14, 2.6), iron = std(0x3c3436, { metalness: 0.7, roughness: 0.45 });
      for (const [x, z, s, n] of [[-10.8, -6.6, 1.4, 7], [10.9, -6.8, 1.5, 7], [-9, -8.5, 0.9, 5], [9.2, -8.6, 1, 5], [-11.8, 1.2, 1, 6], [11.9, 2.4, 1.1, 6], [-11.6, 7.4, 0.9, 5], [11.8, 7.6, 1, 5]]) this.crystalCluster(x, z, s, obsidian, n);
      for (const [x, z] of [[-9.9, -3], [9.9, -3], [-10, 3.4], [10, 3.6], [-3.4, -8.8], [3.4, -8.8]]) this.brazier(x, z, iron, 0xff7a2a);
      for (const [x, z, r] of [[-10.9, -1, 0.8], [10.9, -0.2, 0.7], [-11.2, 5.2, 0.6], [6.4, -9, 0.6], [-6.6, -9, 0.55], [11, 5.4, 0.55]]) {
        this.add(displace(new THREE.CylinderGeometry(r, r, 0.05, 14), 0.12, 2, x), lava, x, -0.3, z, { cast: false });
        this.flames.push({ x, y: -0.2, z, color: 0xff7a2a, slow: true });
      }
      // The great forge at the far end.
      this.add(roundedSlab(3.6, 1.5, 1, 0.2, 0.08), stone, 0, -0.35, -8.9);
      this.add(new THREE.CylinderGeometry(0.95, 1.2, 1.5, 8), stone, 0, 1.3, -9.1);
      this.add(new THREE.BoxGeometry(1, 0.55, 0.2), lava, 0, 0.45, -8.15, { cast: false });
      this.add(new THREE.CylinderGeometry(0.7, 0.7, 0.1, 8), lava, 0, 2.06, -9.1, { cast: false });
      this.flames.push({ x: 0, y: 2.2, z: -9.1, color: 0xff8a3a, big: true });
      for (const [x, z, s] of [[-12.2, -2.4, 0.8], [12.2, -1.8, 0.9], [-10.6, 6.6, 0.6], [10.2, -5, 0.6], [7.3, -8.7, 0.5]]) this.rock(x, z, s, rock);
      this.waterfall(-13, 3.4, 1.8, 0xff6a1a, -Math.PI / 2); this.waterfall(13, 0.9, 1.7, 0xff6a1a, Math.PI / 2);
    } else {
      const violet = std(0xa884ff, { transparent: true, opacity: 0.9, roughness: 0.12, emissive: 0x6a34d8, emissiveIntensity: 0.75, flatShading: true });
      const teal = [0x5a6ad0, 0x8a5ac8, 0x4a8ad8].map((c) => this.swayMaterial(c, { emissive: c, emissiveIntensity: 0.18, roughness: 0.85 }));
      for (const [x, z, s] of [[-10.8, -6.7, 1.2], [10.9, -6.8, 1.25], [-9, -8.6, 0.9], [9.2, -8.6, 0.95], [-12, 7.6, 0.9], [12, 7.4, 0.95]]) this.tree(x, z, s, std(0x4a3a70), teal);
      for (const [x, z, s, n] of [[-10.7, 0.6, 1, 6], [10.8, 1.2, 1.1, 6], [-11.6, 4.4, 0.7, 5], [11.6, 4.8, 0.7, 5], [-11.7, -3, 0.7, 5]]) this.crystalCluster(x, z, s, violet, n);
      for (const [x, z, h] of [[-3, -8.7, 2.5], [3, -8.7, 2.5], [-9.9, -3.2, 1.6], [9.9, -3.2, 1.6]]) this.pillar(x, z, h, stone, trim);
      // Armillary sphere floating over the back altar.
      const orb = new THREE.Group();
      orb.position.set(0, 2.5, -9.1);
      this.add(new THREE.SphereGeometry(0.55, 24, 16), glowMat(0xffd890, 1.5), 0, 0, 0, { parent: orb, cast: false });
      [1, 1.32, 1.64].forEach((r, i) => {
        const ring = this.add(new THREE.TorusGeometry(r, 0.045, 8, 48), trim, 0, 0, 0, { parent: orb, rot: [i * 1.1, i * 0.7, 0] });
        const moon = this.add(new THREE.SphereGeometry(0.13, 10, 8), glowMat([0x9ad0ff, 0xff9ae8, 0xc8ff9a][i], 1.8), r, 0, 0, { parent: ring, cast: false });
        void moon;
        this.spin.push({ o: ring, axis: "z", speed: 0.5 - i * 0.14 });
      });
      this.group.add(orb);
      for (const [x, y, z, r, c] of [[-22, -8, -13, 3.4, 0x6a4ac8], [24, -11, 4, 4.4, 0xc86aa8], [16, -10, -20, 2.4, 0x4a9ad8]]) {
        const planet = this.add(new THREE.SphereGeometry(r, 32, 20), std(c, { emissive: c, emissiveIntensity: 0.18, bumpMap: tex, bumpScale: 4, map: tex }), x, y, z, { cast: false });
        this.add(new THREE.RingGeometry(r * 1.35, r * 1.9, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), x, y, z, { rot: [-1.2, 0.3, 0], noShadow: true });
        this.spin.push({ o: planet, speed: 0.05 });
      }
      this.tufts(260, 0x8a7ae0, 0.28); this.flowers(130, [0xffd890, 0xff9ae8, 0x9ad0ff]);
      this.waterfall(-13, -1, 2, 0xa88aff, -Math.PI / 2); this.waterfall(13.1, 0.2, 2, 0xa88aff, Math.PI / 2);
      for (const [x, y, z] of [[-9.6, 2.8, -6], [9.8, 3, -5.8], [-10.6, 2.4, 2.8], [10.6, 2.5, 3.2]]) this.lantern(x, y, z, 0xffc8f0);
    }
  }
  update(dt, fx) {
    this.time += dt;
    this.wind.value = this.time;
    this.abyss.material.uniforms.t.value = this.time;
    this.updateCells(dt);
    for (const s of this.sway) s.o.position.y = s.o.userData.y + Math.sin(this.time * s.speed + s.phase) * s.bob;
    for (const s of this.spin) {
      s.o.rotation[s.axis || "y"] += dt * s.speed;
      if (s.bob) s.o.position.y = s.y + Math.sin(this.time * 1.4 + s.phase) * s.bob;
    }
    if (this.half) this.half.material.opacity = this.hideBoard ? 0 : 0.35 + Math.sin(this.time * 1.5) * 0.12;
    // Ambient motes, flames and spray come from the shared particle system.
    const T = THEMES[this.theme], q = fx.quality;
    if (Math.random() < dt * 11 * q) {
      const x = (Math.random() - 0.5) * 30, z = (Math.random() - 0.5) * 24;
      if (T.particle === "snow") fx.part({ x, y: 9, z, vx: -0.5, vy: -1.5, vz: 0.2, life: 6.5, size: 0.13, color: 0xffffff, add: 0, alpha: 0.8, fade: 0.15 });
      else if (T.particle === "leaf") fx.part({ x, y: 7, z, vx: 0.8, vy: -0.8, vz: 0.4, life: 8, size: 0.2, color: Math.random() < 0.4 ? 0xffb0c8 : 0xb8e878, add: 0, type: 4, spin: 2, wobble: 1, fade: 0.15 });
      else if (T.particle === "ember") fx.part({ x, y: -1 + Math.random() * 2, z, vx: 0.4, vy: 1.4, vz: 0, life: 5, size: 0.1, color: 0xff9a4a, power: 3, wobble: 1.2, fade: 0.2 });
      else fx.part({ x, y: Math.random() * 6, z, vx: 0.1, vy: 0.25, vz: 0, life: 4, size: 0.17, color: Math.random() < 0.5 ? 0xffe0a0 : 0xc8a8ff, power: 2.2, type: 3, fade: 0.4, spin: 1 });
    }
    for (const f of this.flames) if (Math.random() < dt * (f.big ? 34 : f.slow ? 5 : 16) * q)
      fx.part({ x: f.x + (Math.random() - 0.5) * (f.big ? 0.9 : 0.35), y: f.y, z: f.z + (Math.random() - 0.5) * 0.3, vx: 0, vy: f.big ? 2.4 : 1.5, vz: 0, life: 0.7, size: f.big ? 0.8 : 0.42, color: f.color, power: 1.6, shrink: 1 });
  }
}
