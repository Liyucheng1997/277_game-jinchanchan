// Entry point: owns the arena scene and exposes window.Arena3D to the game UI.
// Rebuild with: node scripts/build-3d.cjs
import { Stage, THREE } from "./stage.mjs";
import { World, THEMES } from "./world.mjs";
import { FX, RECIPES } from "./fx.mjs";
import { Actor, Legend, assetFor, evict, manifest, modelStore } from "./actors.mjs";
import { LEGENDS } from "./creatures.mjs";

const query = new URLSearchParams(location.search);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const actors = new Map();
const byUnit = new WeakMap();
const legends = new Map();
let stage = null, world = null, fx = null, initStart = 0, evictT = 0, avg = 16, orbs = null, preview = null;

const api = (window.Characters3D = window.Arena3D = {
  manifest, modelStore, actors, THEMES, legendIds: Object.keys(LEGENDS),
  status: "loading",
  enabled: query.get("models") !== "off",
  get ready3d() { return !!stage; },
  get stage() { return stage; },
  get fx() { return fx; },
  get world() { return world; },
  get scene() { return stage.scene; },
  budget() { return performance.now() - initStart < 9; },
  actorOf(u) { return u && typeof u === "object" ? byUnit.get(u) : null; },

  // Resolve once all requested champions are downloaded and parsed.
  async ready(ids) {
    if (!stage) return false;
    const records = ids.flatMap((id) => { const c = manifest[id]; return c ? [c, c.form, c.companion].filter(Boolean) : []; }).map(assetFor);
    records.forEach((r) => (r.pins = (r.pins || 0) + 1));
    try { return (await Promise.all(records.map((r) => r.promise))).every(Boolean); }
    finally { setTimeout(() => records.forEach((r) => r.pins--), 1000); }
  },
  preload(ids) { if (stage) for (const id of ids) if (manifest[id]) assetFor(manifest[id]); },

  attach(el, unit, side) {
    if (!stage || actors.has(el)) return;
    const a = new Actor(api, el, unit, side);
    actors.set(el, a);
    byUnit.set(unit, a);
    if (unit.star > 1 && el.seat && el.seat.kind !== "combat" && api.fresh?.has(unit)) { api.fresh.delete(unit); api.starUp(a); }
    else if (el.seat?.kind === "bench" && api.dropNext) { a.pos.y = 3.2; }
    return a;
  },
  fresh: new WeakSet(),
  starUp(a) {
    const three = a.unit.star === 3, c = three ? 0xffd040 : 0xbfe4ff, p = a.pos.clone();
    a.pop = 1; a.uniforms.uFlash.value = 1;
    fx.pillar(p, c, three ? 1.7 : 1, three ? 12 : 6, three ? 1.5 : 0.8);
    fx.burst(p.clone().setY(1), c, three ? 60 : 26, { speed: three ? 7 : 4, up: 3, g: 6, type: 3, size: 0.36, life: 1.1, spin: 4 });
    fx.rune(p, three ? 3 : 1.7, c, three ? 2.2 : 1.2, { spin: 3 });
    if (three) { stage.shake(9, 0.6); stage.grade.uniforms.flash.value = 0.35; fx.fountain(p.setY(1), [0xffd040, 0xffffff, 0xff8ad0, 0x7ae0ff], 90, { speed: 6 }); }
  },

  // ---------- pointer interaction ----------
  drag(el, px, py) { const a = actors.get(el); if (a) a.drag = View.ground(px, py - 14, 0.4); world.dragging = !!el; },
  drop(el) { const a = actors.get(el); if (a?.drag) { a.drag = null; a.px = a.py = null; } world.dragging = false; world.hover = null; },
  hover(key) { if (world) world.hover = key; },

  // ---------- combat events ----------
  event(e) {
    if (!stage) return;
    const u = e.unit, a = api.actorOf(u);
    a?.event(e);
    const color = u?.heroId ? heroColor(u.heroId) : u?.side ? "#ff9a78" : "#a3e0c0";
    switch (e.type) {
      case "spawn": { const p = fx.P(u); fx.ring(p, 1.2, color, 0.6); fx.smoke(p, 0x6a6460, 6); fx.burst(p, color, 14, { up: 2 }); break; }
      case "cast": { const p = fx.P(u, 1); fx.flash(p, color, 1.7, 0.3); fx.ring(p, 1.3, color, 0.45); stage.light(p, color, 14, 0.35); break; }
      case "skill": {
        try { RECIPES[e.hero]?.(fx, e, u, heroColor(e.hero)); } catch (error) { console.warn("skill fx", e.hero, error); }
        break;
      }
      case "attack": {
        const t = e.target, style = HERO_STYLE[u.heroId]?.[1] || (e.ranged ? "orb" : "slash"), d = Hex.distance(u, t);
        if (e.ranged && u.range > 1) {
          const kind = style === "slash" ? "orb" : style;
          fx.shot(fx.P(u, 1.05), fx.live(t, 0.85), color, Math.max(0.12, Math.min(0.45, d * 0.065)), { kind, size: kind === "orb" ? 0.62 : 1, hit: (q) => { fx.burst(q, color, 5, { speed: 3, life: 0.3, size: 0.16 }); fx.flash(q, color, 0.7, 0.14); } });
          if (kind === "bullet") fx.flash(fx.P(u, 1.05), "#ffe0a0", 0.9, 0.09);
        } else {
          const p = fx.P(t, 0.9), from = fx.P(u), yaw = Math.atan2(p.x - from.x, p.z - from.z);
          fx.after(0.09, () => { fx.slash(p, color, { r: 0.85, yaw, tilt: 0.3 + Math.random() * 0.9, roll: Math.random() - 0.5, life: 0.2 }); fx.burst(p, color, 5, { speed: 4, life: 0.25, streak: 0.045, size: 0.09, dir: V(p.x - from.x, 0, p.z - from.z), spread: 1.4 }); });
        }
        break;
      }
      case "damage": if (e.crit && e.amount > 60) { const p = fx.P(u, 1); fx.burst(p, 0xffe08a, 7, { speed: 6, life: 0.28, streak: 0.05, size: 0.1 }); if (e.amount > 900) stage.shake(4, 0.2); } break;
      case "heal": if (Math.random() < 0.4) fx.burst(fx.P(u, 0.5), 0x8affa8, 4, { speed: 0.8, up: 1.6, size: 0.2, life: 0.8 }); break;
      case "shield": fx.bubble(u, 0x9cf4ff, 0.55, { r: 0.9 }); break;
      case "area":
        // Channelled skills tick many times a second; one ring is enough.
        if (a && stage.time - (a.areaAt || -9) < 0.55) break;
        if (a) a.areaAt = stage.time;
        fx.ring(e.center.fid ? fx.P(e.center) : fx.P({ x: e.center.x, y: e.center.y }), 0.8 + View.HEX * e.radius, color, 0.5); break;
      case "bolt": if (e.source?.heroId === "Brand") fx.shot(fx.P(u), fx.live(e.target), 0xff7a2a, 0.2, { size: 1.3, hit: (q) => { fx.burst(q, 0xff9a3a, 12, { speed: 4, up: 2, g: 6 }); fx.flash(q, 0xff7a2a, 1.8); } }); else fx.bolt(fx.P(u), fx.live(e.target), 0xbfe8ff, 0.3); break;
      case "beam": if (!RECIPES[u.heroId]) fx.beam(fx.P(u), fx.P(e.target), color, 0.3, 0.35); break;
      case "dash": fx.dash(e.from, { x: u.x, y: u.y }, color); break;
      case "death": {
        const p = fx.P(u, 0.8), c = u.side ? 0xff8a6a : 0x7ae0ff;
        fx.burst(p, c, 20, { speed: 3, up: 2.5, g: 4, life: 1 }); fx.ring(p, 1.3, c, 0.6); fx.smoke(p, 0x3a3a44, 6);
        if (["dragon", "herald"].includes(u.creepId)) { fx.explode(p, c, 3, 12); fx.fountain(p, [0xffd040, 0xffe88a, 0xffffff], 80); }
        break;
      }
      case "command": api.command(e); break;
    }
  },
  // Tactician battle orders.
  command(e) {
    const E = Game.engine, team = E?.alive(e.side) || [], foes = E?.alive(1 - e.side) || [], me = legends.get(e.side ? "foe" : "me");
    me?.dance(1.6);
    const p = e.at ? fx.P({ x: e.at.x, y: e.at.y }) : null, from = me ? me.pos.clone().setY(1.2) : V(0, 1, 6);
    const sky = (color) => { fx.rune(V(0, 0, e.side ? -3 : 3), 7, color, 1.4, { spin: 1.4, soft: 1, alpha: 0.7 }); };
    switch (e.id) {
      case "bubble": sky(0x5ac8ff); for (const t of team) { fx.shot(from, fx.live(t), 0x5ac8ff, 0.45, { arc: 2.5, hit: () => { fx.pillar(fx.P(t), 0x7ae0ff, 0.9, 4, 0.6); fx.burst(fx.P(t), 0x9affd8, 14, { up: 2.5, speed: 2 }); } }); } break;
      case "ember": if (p) fx.meteor(p, 0xff6a1a, { life: e.delay || 0.9, size: 1.1, r: 2.8, h: 15, shake: 13, hit: () => { fx.pillar(p, 0xff8a2a, 0.9, 6, 1.8); fx.spikes(p, 2.2, 0x5a2a1a, { n: 12, h: 0.9, glow: 0.4 }); } }); break;
      case "frost": sky(0x9fe0ff); for (const t of foes) { fx.rune(fx.P(t), 1.2, 0x9fe0ff, 2, { snow: 0xffffff }); fx.spikes(fx.P(t), 0.7, 0xaee8ff, { n: 6, h: 0.9, life: 1.1 }); } stage.shake(5, 0.4); break;
      case "shade": if (e.unit) { fx.smoke(fx.P(e.unit), 0x3a1a5a, 18); fx.bubble(e.unit, 0xb06aff, 1.5, { power: 1.6 }); fx.rune(fx.live(e.unit), 1.6, 0xb06aff, 1.5, { spin: -4 }); } break;
      case "pebble": sky(0xffc86a); for (const t of team) { fx.bubble(t, 0xffd890, 2.2, { power: 1.3 }); fx.spikes(fx.P(t), 0.9, 0x9a8a70, { n: 7, h: 0.7, glow: 0.1 }); } stage.shake(5, 0.35); break;
      case "sprout": if (p) { fx.pillar(p, 0x9aff6a, 1.1, 6, 1.1); fx.burst(p, 0x8ae05a, 34, { type: 4, add: 0, up: 4, speed: 4, g: 5, size: 0.3, spin: 6 }); fx.spikes(p, 1.2, 0x5a8a3a, { n: 9, h: 1, glow: 0.1 }); } break;
      case "gear": sky(0xffd84a); for (const t of team) { fx.bolt(from, fx.live(t), 0xffe88a, 0.4, { width: 0.26 }); fx.orbit(t, 0xffd84a, 4, { count: 2, r: 0.7, speed: 12, height: 0.3, size: 0.26 }); } break;
      case "nova": if (p) { fx.rune(p, 4.2, 0xc88aff, 1.3, { spin: -6 }); fx.after(0.05, () => { for (const t of foes) fx.tether(t, { x: e.at.x, y: e.at.y, alive: true }, 0xd89aff, 0.5, { width: 0.2 }); }); fx.after(0.45, () => fx.explode(p, 0xb06aff, 2.6, 9)); } break;
    }
  },

  // ---------- scene state ----------
  setTheme(id) { world?.setTheme(id); },
  setMenu(on) { if (stage) stage.menu = on; },
  setQuality(q) { api.quality = q; if (stage && q !== "auto") stage.setQuality(q); if (fx) fx.quality = { low: 0.35, medium: 0.7 }[q] || 1; },
  setLey(map) { if (world) world.ley = map; },
  setCarousel(on) { if (world) world.hideBoard = on; },
  setTargeting(color, cells) { if (world) { world.targeting = color; world.area = cells ? new Set(cells) : null; world.areaColor = color; } },
  legend(key) { return legends.get(key); },
  setLegend(key, id, x, z, home) {
    if (!stage) return;
    let l = legends.get(key);
    if (!id) { if (l) { l.dispose(); legends.delete(key); } return; }
    if (l && l.id !== id) { l.dispose(); l = null; }
    if (!l) { l = new Legend(api, id); l.set(x, z, true); legends.set(key, l); }
    if (home !== undefined) l.home = home;
    l.set(x, z);
    return l;
  },
  // Survivors hurl their energy at the losing player's legend.
  finale(winner, side) {
    if (!stage) return;
    const loser = legends.get(winner ? "me" : "foe"), pos = loser?.pos.clone() || V(winner ? -9 : 9, 0, winner ? 6 : -6);
    let i = 0;
    for (const a of actors.values()) if (a.unit.fid && a.unit.alive && a.unit.side === winner && a.el.seat?.kind === "combat")
      fx.shot(a.pos.clone().setY(1.2), pos.clone().setY(0.9), winner ? 0xff7a5a : 0x6ad8ff, 0.5, { arc: 3, size: 1.1, delay: 0.25 + i++ * 0.1, hit: (q) => { fx.burst(q, winner ? 0xff7a5a : 0x6ad8ff, 10, { speed: 4 }); fx.flash(q, 0xffffff, 1.4, 0.15); loser?.hit(); stage.shake(3, 0.15); } });
    legends.get(winner ? "foe" : "me")?.dance(3);
    void side;
  },
  celebrate(list) { if (stage) for (const x of [-7, 0, 7]) fx.after(Math.random() * 0.5, () => fx.fountain(V(x, 0.5, -2), list || [0xffd040, 0xff8ad0, 0x7ae0ff, 0xffffff], 60, { speed: 5 })); },
  coins(px, py, n = 8) { if (!stage) return; const g = View.ground(px, py, 0); fx.fountain(V(g.x, 0.4, g.z), [0xffd040, 0xffe88a], n, { speed: 2, type: 0 }); },

  // Loot orbs beside the board; the legend runs over to collect them.
  syncLoot(loot) {
    if (!stage) return;
    const key = loot ? `${loot.gold}|${loot.items.length}|${loot.pirateChests || 0}|${loot.fortuneBags || 0}` : "";
    if (orbs?.key === key || (!orbs && !loot)) return;
    if (orbs) {
      if (!loot) for (const o of orbs.list) { fx.burst(o.position, o.userData.color, 18, { speed: 4, up: 3, g: 6, type: 3, size: 0.32 }); fx.flash(o.position, o.userData.color, 2); }
      for (const o of orbs.list) stage.scene.remove(o);
      orbs = null;
    }
    if (!loot) return;
    const c = View.legacy(LOOT_SPOT.x, LOOT_SPOT.y), n = Math.min(5, 1 + loot.items.length), list = [];
    for (let i = 0; i < n; i++) {
      const color = loot.fortuneBags ? 0xff5a4a : loot.pirateChests ? 0xffb040 : loot.items.length > 2 ? 0xffd040 : i ? 0x5ab0ff : 0xe8f4ff;
      const g = new THREE.Group(), shell = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.88 }));
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 28), new THREE.MeshStandardMaterial({ color: 0xffd890, metalness: 0.8, roughness: 0.25, emissive: 0x5a3a10 }));
      shell.castShadow = true;
      g.add(shell, band);
      const a = (i / n) * 6.28;
      g.userData = { color, phase: i * 1.3, y: 0.45 };
      g.position.set(c.x + (n > 1 ? Math.cos(a) * 0.75 : 0), 5 + i, c.z + (n > 1 ? Math.sin(a) * 0.75 : 0));
      stage.scene.add(g);
      list.push(g);
    }
    orbs = { key, list };
  },

  reset() { fx?.clear(); },
  frame(dt) {
    if (!stage) return;
    initStart = performance.now();
    avg = avg * 0.95 + Math.min(100, dt * 1000) * 0.05;
    if ((api.quality || "auto") === "auto" && stage.time > 6) {
      // Step down only after sustained slow frames; never oscillate back up.
      api.slow = avg > 27 ? (api.slow || 0) + dt : 0;
      if (api.slow > 3) { api.slow = 0; const next = stage.quality === "high" ? "medium" : "low"; if (stage.quality !== "low") { stage.setQuality(next); fx.quality = next === "medium" ? 0.7 : 0.4; } }
    }
    const paused = G?.paused || (UI.blocking && !stage.menu), speed = G ? Game.tempo() : 1, step = Math.min(dt, 0.05);
    for (const [el, a] of actors) if (!el.isConnected) { a.dispose(); actors.delete(el); }
    if (!paused) {
      for (const a of actors.values()) if (!a.gone) a.update(step, speed);
      fx.update(step * speed);
    } else for (const a of actors.values()) if (!a.root && !a.creature) a.update(0, 1);
    for (const l of legends.values()) l.update(step);
    if (orbs) for (const o of orbs.list) {
      const y = o.userData.y + Math.sin(stage.time * 2 + o.userData.phase) * 0.12;
      o.position.y += (y - o.position.y) * Math.min(1, dt * 7);
      o.rotation.y += dt * 1.4; o.rotation.z = Math.sin(stage.time + o.userData.phase) * 0.4;
      if (Math.random() < dt * 5) fx.part({ x: o.position.x + (Math.random() - 0.5) * 0.7, y: 0.2, z: o.position.z + (Math.random() - 0.5) * 0.7, vx: 0, vy: 1.6, vz: 0, life: 0.9, size: 0.17, color: o.userData.color, type: 3, power: 2 });
    }
    world.update(step, fx);
    stage.update(step);
    stage.render();
    if (preview) preview.frame(step);
    if ((evictT += dt) > 2) { evictT = 0; evict(actors.values()); }
  },
});

try {
  if (location.protocol === "file:") throw new Error("Use the local HTTP server for 3D assets");
  if (!api.enabled) throw new Error("3D disabled by ?models=off");
  stage = new Stage(document.querySelector("#scene"));
  world = new World(stage);
  fx = new FX(stage);
  fx.actorOf = api.actorOf;
  world.setTheme("verdant");
  stage.grade.uniforms.flash.value = 0;
  api.status = "ready";
  document.documentElement.classList.add("arena-3d");
  document.querySelector("#scene").addEventListener("webglcontextlost", (e) => { e.preventDefault(); location.reload(); });
} catch (error) {
  stage = null;
  api.status = "fallback";
  document.documentElement.classList.add("arena-2d");
  console.warn("3D unavailable; retaining portraits:", error);
}
