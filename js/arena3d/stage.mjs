// Renderer, camera, lights and post-processing for the arena.
import * as THREE from "../../tmp/3d/node_modules/three/build/three.module.js";
import { EffectComposer } from "../../tmp/3d/node_modules/three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "../../tmp/3d/node_modules/three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "../../tmp/3d/node_modules/three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "../../tmp/3d/node_modules/three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "../../tmp/3d/node_modules/three/examples/jsm/postprocessing/OutputPass.js";

const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    vignette: { value: 0.34 },
    saturation: { value: 1.12 },
    tint: { value: new THREE.Color(1, 1, 1) },
    flash: { value: 0 },
    pulse: { value: 0 },
  },
  vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vignette,saturation,flash,pulse; uniform vec3 tint; varying vec2 vUv;
    void main(){
      vec2 d=vUv-.5; float r=dot(d,d);
      vec4 c=texture2D(tDiffuse,vUv);
      float g=dot(c.rgb,vec3(.299,.587,.114));
      c.rgb=mix(vec3(g),c.rgb,saturation)*tint;
      c.rgb*=1.-smoothstep(.12,.62,r)*vignette;
      c.rgb+=vec3(.75,.06,.05)*pulse*smoothstep(.1,.5,r);
      c.rgb=mix(c.rgb,vec3(1.),flash);
      gl_FragColor=c;
    }`,
};

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false }));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x0b1c26, 40, 78);
    this.camera = new THREE.PerspectiveCamera(View.FOV, View.W / View.H, 1, 220);
    this.playPos = new THREE.Vector3(...View.cam);
    this.playLook = new THREE.Vector3(...View.look);
    this.camPos = this.playPos.clone();
    this.camLook = this.playLook.clone();
    this.cinematic = 0; // 0 = fixed gameplay camera, 1 = orbiting menu camera
    this.shakeT = 0;
    this.shakeMag = 0;
    this.time = 0;

    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x2a3a2a, 1.1);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
    this.sun.position.set(-11, 20, 6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -15, right: 15, top: 14, bottom: -14, near: 2, far: 50 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.rim = new THREE.DirectionalLight(0x8fc8ff, 1.1);
    this.rim.position.set(9, 10, -16);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.rim);
    // Pooled lights for spells: created once so shaders never recompile.
    this.flashes = Array.from({ length: 4 }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 9, 1.6);
      l.userData = { life: 0, max: 1, power: 0 };
      this.scene.add(l);
      return l;
    });

    const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, target);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(16, 16), 0.5, 0.55, 1.0);
    this.grade = new ShaderPass(GRADE);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.grade);
    this.quality = "high";
    this.resize();
    addEventListener("resize", () => this.resize());
  }
  setQuality(q) {
    this.quality = q;
    const shadows = q !== "low";
    if (this.sun.castShadow !== shadows) {
      this.sun.castShadow = shadows;
      this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    }
    this.bloom.enabled = q !== "low";
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, cap = { high: 1.75, medium: 1.25, low: 0.85 }[this.quality];
    const ratio = Math.min(devicePixelRatio || 1, cap);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.bloom.setSize((w * ratio) / 2, (h * ratio) / 2);
    // The HUD is a 1600×900 box scaled to fit; the arena bleeds past it.
    const s = Math.min(w / View.W, h / View.H);
    this.camera.setViewOffset(View.W * s, View.H * s, -(w - View.W * s) / 2, -(h - View.H * s) / 2, w, h);
    this.camera.updateProjectionMatrix();
  }
  shake(mag, dur = 0.3) {
    if (mag >= this.shakeMag || this.shakeT <= 0) this.shakeMag = mag;
    this.shakeT = Math.max(this.shakeT, dur);
  }
  light(pos, color, power = 30, life = 0.35, range = 9) {
    const l = this.flashes.reduce((a, b) => (b.userData.life < a.userData.life ? b : a));
    l.position.copy(pos);
    l.color.set(color);
    l.distance = range;
    Object.assign(l.userData, { life, max: life, power });
  }
  update(dt) {
    this.time += dt;
    for (const l of this.flashes) {
      const d = l.userData;
      d.life = Math.max(0, d.life - dt);
      l.intensity = d.life > 0 ? d.power * (d.life / d.max) : 0;
    }
    const want = this.menu ? 1 : 0;
    this.cinematic += (want - this.cinematic) * Math.min(1, dt * 2.6);
    if (Math.abs(want - this.cinematic) < 0.0015) this.cinematic = want;
    const k = this.cinematic * this.cinematic * (3 - 2 * this.cinematic);
    this.camPos.copy(this.playPos);
    this.camLook.copy(this.playLook);
    if (k > 0) {
      const a = Math.sin(this.time * 0.09) * 0.55;
      const orbit = new THREE.Vector3(Math.sin(a) * 19 - 3, 8.2 + Math.sin(this.time * 0.13) * 0.8, Math.cos(a) * 19);
      this.camPos.lerp(orbit, k);
      this.camLook.lerp(new THREE.Vector3(-3.4, 1.1, 0), k);
    }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const m = Math.max(0, this.shakeMag * Math.min(1, this.shakeT * 5)) * 0.022;
      this.camPos.x += (Math.random() - 0.5) * m;
      this.camPos.y += (Math.random() - 0.5) * m;
      this.camLook.x += (Math.random() - 0.5) * m;
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    const g = this.grade.uniforms;
    g.flash.value = Math.max(0, g.flash.value - dt * 1.8);
    g.pulse.value += ((this.danger || 0) * (0.5 + 0.5 * Math.sin(this.time * 3)) - g.pulse.value) * Math.min(1, dt * 4);
  }
  render() {
    this.composer.render();
  }
}
export { THREE };
