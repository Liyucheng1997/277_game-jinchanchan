// 海克斯大乱斗 · 对局模拟（不依赖渲染，可在 Node 中直接运行）。
import { CLASSES, RANGE_BY_TIER, KITS, AUGMENTS, AUG_BY_ID, AUG_LEVELS, ITEMS, ITEM_BY_ID } from "./data.mjs";

export const MAP = { half: 61, width: 5.6, fountain: 58, towerRange: 8.5 };
const BASE_CD = [7, 11, 13, 80];
const RANK_ORDER = [0, 1, 2, 0, 0, 3, 0, 1, 0, 1, 3, 1, 1, 2, 2, 3, 2, 2];
const RELICS = [[-25, -4.5], [-9, 4.5], [9, -4.5], [25, 4.5]];
const BAD_FOR = {
  ad: ["arcane", "spellblade"],
  ap: ["blade", "rapid", "keen", "barrage", "tempo", "enchant", "might", "lightning", "jeweled"],
};
const hyp = Math.hypot;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => hyp(a.x - b.x, a.z - b.z);

export function rankOf(level, slot) {
  let n = 0;
  for (let i = 0; i < level && i < 18; i++) if (RANK_ORDER[i] === slot) n++;
  return n;
}
export function xpNeed(level) {
  return 240 + 95 * (level - 1);
}

export class Sim {
  constructor({ heroes, roster, difficulty = 1, random = Math.random }) {
    this.H = heroes;
    this.rand = random;
    this.difficulty = difficulty; // 0 简单 1 普通 2 困难
    this.time = 0;
    this.nextId = 1;
    this.units = [];
    this.heroes = [];
    this.missiles = [];
    this.projectiles = [];
    this.zones = [];
    this.timers = [];
    this.events = [];
    this.kills = [0, 0];
    this.winner = null;
    this.wave = 0;
    this.nextWave = 6;
    this.relics = RELICS.map(([x, z], i) => ({ id: i, x, z, alive: false, respawn: 25 }));
    this.structs = [[], []];
    this.buildStructures();
    const slots = [0, 0];
    for (const r of roster) this.addHero(r, slots[r.team]++);
    this.player = this.heroes.find((h) => h.isPlayer) || null;
    this.recalcT = 0;
    this.topLevel = 3;
  }

  // ---------- setup ----------
  buildStructures() {
    for (const team of [0, 1]) {
      const s = team ? 1 : -1;
      const mk = (type, x, z, hp, opt = {}) => {
        const u = {
          id: this.nextId++, kind: "struct", type, team, x: s * x, z: s * z, r: type === "nexus" ? 2.2 : 1.3,
          hp, maxHp: hp, alive: true, armor: 55, mr: 55, fx: [], shields: [], vuln: false,
          attacks: type === "tower", range: MAP.towerRange, atkCd: 0, target: null, ramp: 0, ...opt,
        };
        this.units.push(u);
        return u;
      };
      const outer = mk("tower", 17, 3, 3600, { label: "外塔" });
      const inner = mk("tower", 30, -3, 3900, { label: "内塔" });
      const inhib = mk("inhib", 40, 0, 3000, { label: "召唤水晶" });
      const n1 = mk("tower", 46.5, 2.7, 3300, { label: "门牙塔" });
      const n2 = mk("tower", 46.5, -2.7, 3300, { label: "门牙塔" });
      const nexus = mk("nexus", 52.5, 0, 4800, { label: "水晶枢纽" });
      outer.vuln = true;
      this.structs[team] = [[outer], [inner], [inhib], [n1, n2], [nexus]];
    }
  }
  addHero(r, slot) {
    const data = this.H[r.heroId], kit = KITS[r.heroId];
    const s = r.team ? 1 : -1;
    const h = {
      id: this.nextId++, kind: "hero", heroId: r.heroId, name: data.name, team: r.team, isPlayer: !!r.player,
      cls: kit.cls, scale: kit.scale, kit: kit.kit, baseRange: RANGE_BY_TIER[data.range] || 1.9,
      x: s * (MAP.fountain - 1), z: (slot - 2) * 1.6, r: 0.6, face: r.team ? -Math.PI / 2 : Math.PI / 2,
      level: 3, xp: 0, gold: 1400, items: [], augs: [], perm: { ad: 0, ap: 0, hp: 0 },
      augChoices: 1, augIndex: 0, offers: null, rerolls: 2,
      cds: [0, 0, 0, 0], cdMax: [1, 1, 1, 1], sums: [{ id: "flash", name: "闪现", cd: 0, max: 110 }, { id: "heal", name: "治疗术", cd: 0, max: 100 }],
      hp: 1, maxHp: 1, alive: true, respawn: 0, fx: [], shields: [], atkCd: 0, attacks: 0,
      order: null, target: null, dash: null, channel: 0, empower: null, invuln: 0,
      kills: 0, deaths: 0, assists: 0, dmgDealt: 0, cs: 0, hitBy: new Map(), lastCombat: -99, aggroUntil: 0,
      st: {}, bot: r.player ? null : { think: this.rand() * 0.3, retreat: false, lane: (this.rand() * 2 - 1) * 3.6 },
    };
    this.recalc(h);
    h.hp = h.maxHp;
    this.units.push(h);
    this.heroes.push(h);
    return h;
  }

  // ---------- stats ----------
  sumStats(h) {
    const S = {};
    const add = (o) => { if (o) for (const k in o) S[k] = (S[k] || 0) + o[k]; };
    for (const id of h.augs) add(AUG_BY_ID[id].stats);
    for (const id of h.items) add(ITEM_BY_ID[id].stats);
    for (const e of h.fx) if (e.type === "buff") add(e.v);
    return S;
  }
  flag(h, name) {
    if (h.kind !== "hero") return 0;
    let v = 0;
    for (const id of h.augs) v += AUG_BY_ID[id].flags?.[name] || 0;
    return v;
  }
  recalc(h) {
    const c = CLASSES[h.cls], L = h.level - 1, S = this.sumStats(h);
    const g = (k) => S[k] || 0;
    const low = this.flag(h, "berserk") && h.hp / h.maxHp < 0.4;
    h.baseAd = c.ad + c.adG * L;
    h.ad = (h.baseAd + g("ad") + h.perm.ad) * (1 + g("adPct"));
    h.ap = (g("ap") + h.perm.ap) * (1 + g("apPct"));
    const max = (c.hp + c.hpG * L + g("hp") + h.perm.hp) * (1 + g("hpPct"));
    if (h.maxHp > 1 && max !== h.maxHp) h.hp = max > h.maxHp ? h.hp + (max - h.maxHp) : Math.min(h.hp, max);
    h.maxHp = max;
    h.armor = c.armor + c.armorG * L + g("armor");
    h.mr = c.mr + c.mrG * L + g("mr");
    const tempo = (h.st.tempo || 0) * this.flag(h, "tempo");
    h.as = Math.min(3, c.as * (1 + c.asG * L + g("as") + tempo + (low ? 0.45 : 0)));
    h.ms = c.ms * (1 + g("ms"));
    h.range = h.baseRange + g("range") * (h.baseRange < 3 ? 0.4 : 1);
    h.haste = 25 + g("haste");
    h.crit = Math.min(1, g("crit"));
    h.critDmg = 1.75 + g("critDmg");
    h.vamp = g("vamp") + (low ? 0.15 : 0);
    h.amp = g("amp") + (h.isPlayer || this.difficulty === 1 ? 0 : this.difficulty === 0 ? -0.15 : 0.08);
    h.dr = Math.min(0.8, g("dr"));
    h.pen = Math.min(0.6, g("pen"));
    h.size = 1 + g("size");
    h.regenPct = 0.004 + g("regenPct");
    h.abilityRange = 1 + g("abilityRange");
    h.sumHaste = g("sumHaste");
    h.ultHaste = g("ultHaste");
    h.goldMult = 1 + g("goldMult");
  }
  has(u, type) {
    for (const e of u.fx) if (e.type === type) return e;
    return null;
  }
  effect(u, type, dur, v) {
    if (!u.alive || u.kind === "struct") return;
    if (type === "stun" && u.kind === "hero") {
      if (this.has(u, "unstoppable")) return;
      u.channel = 0;
    }
    const old = type !== "buff" && type !== "burn" ? this.has(u, type) : null;
    if (old) {
      old.until = Math.max(old.until, this.time + dur);
      if (typeof v === "number") old.v = Math.max(old.v, v);
    } else u.fx.push({ type, until: this.time + dur, v });
    if (type === "buff" && u.kind === "hero") this.recalc(u);
  }
  applyCc(src, t, cc) {
    if (!cc || !t.alive) return;
    if (cc.stun) this.effect(t, "stun", cc.stun);
    if (cc.slow) this.effect(t, "slow", cc.slow[1], cc.slow[0]);
  }
  shield(u, amount, dur) {
    if (!u.alive) return;
    u.shields.push({ v: amount, until: this.time + dur });
    this.emit({ t: "shield", u });
  }
  shieldOf(u) {
    let n = 0;
    for (const s of u.shields) n += s.v;
    return n;
  }
  heal(u, amount, silent) {
    if (!u.alive || amount <= 0) return;
    const before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + amount);
    if (!silent && u.hp - before >= 8) this.emit({ t: "text", x: u.x, z: u.z, s: "+" + Math.round(u.hp - before), k: "heal" });
  }
  emit(e) {
    this.events.push(e);
  }

  // ---------- queries ----------
  enemiesOf(team, x, z, radius, { heroes = true, minions = true, structs = false } = {}) {
    const out = [];
    for (const u of this.units) {
      if (!u.alive || u.team === team) continue;
      if (u.kind === "hero" ? !heroes : u.kind === "minion" ? !minions : !structs || !u.vuln) continue;
      if (hyp(u.x - x, u.z - z) <= radius + u.r) out.push(u);
    }
    return out;
  }
  alliesOf(team, x, z, radius) {
    return this.heroes.filter((h) => h.alive && h.team === team && hyp(h.x - x, h.z - z) <= radius);
  }

  // ---------- damage ----------
  damage(src, t, amount, type = "phys", o = {}) {
    if (!t.alive || amount <= 0 || this.winner !== null) return 0;
    if (t.invuln > this.time) return 0;
    if (t.kind === "struct" && !t.vuln) return 0;
    const srcHero = src?.kind === "hero";
    if (srcHero) {
      amount *= 1 + src.amp;
      const v = this.flag(src, "verdict");
      if (v && t.hp / t.maxHp < 0.4) amount *= 1 + v;
    }
    if (src?.kind === "minion" && t.kind === "struct") amount *= 0.5;
    if (t.kind === "struct" && this.time > 900) amount *= 1 + (this.time - 900) / 300;
    if (src?.kind === "minion" && t.kind === "hero") amount *= 0.7;
    if (type !== "true") {
      const res = (type === "phys" ? t.armor : t.mr) * (1 - (src?.pen || 0));
      amount *= 100 / (100 + Math.max(0, res));
    }
    amount *= 1 - (t.dr || 0);
    let left = amount;
    if (t.shields.length) {
      for (const s of t.shields) {
        const used = Math.min(s.v, left);
        s.v -= used;
        left -= used;
        if (left <= 0) break;
      }
      t.shields = t.shields.filter((s) => s.v > 0.5);
    }
    t.hp -= left;
    if (srcHero) {
      src.dmgDealt += t.kind === "hero" ? amount : 0;
      if (src.vamp) this.heal(src, amount * src.vamp * (t.kind === "hero" ? 1 : 0.35), true);
      if (t.kind === "hero") {
        t.hitBy.set(src.id, this.time);
        t.lastCombat = src.lastCombat = this.time;
        src.aggroUntil = this.time + 2.5;
        const tp = this.flag(src, "tempest");
        if (tp && !o.proc && (src.st.tempestAt || 0) <= this.time) {
          src.st.tempestAt = this.time + tp;
          this.emit({ t: "bolt", x: t.x, z: t.z, r: 2.5 });
          for (const e of this.enemiesOf(src.team, t.x, t.z, 2.5)) this.damage(src, e, 80 + 0.06 * e.maxHp, "magic", { proc: true });
        }
      }
    }
    if (t.kind === "hero" || srcHero || o.show)
      this.emit({ t: "text", x: t.x, z: t.z, s: String(Math.round(amount)), k: o.crit ? "crit" : type, mine: src === this.player || t === this.player });
    if (t.hp <= 0 && t.alive) this.kill(t, src);
    return amount;
  }
  kill(t, src) {
    if (t.kind === "hero") {
      const ph = this.flag(t, "phoenix");
      if (ph && (t.st.phoenixAt || 0) <= this.time) {
        t.st.phoenixAt = this.time + ph;
        t.hp = t.maxHp * 0.5;
        t.invuln = this.time + 1.2;
        t.fx = t.fx.filter((e) => e.type === "buff");
        this.emit({ t: "revive", u: t });
        return;
      }
    }
    t.alive = false;
    t.hp = 0;
    t.fx = [];
    t.shields = [];
    t.dash = null;
    t.channel = 0;
    this.emit({ t: "death", u: t });
    if (t.kind === "minion") {
      if (src?.kind === "hero") {
        src.gold += t.gold;
        src.cs++;
        if (src === this.player) this.emit({ t: "text", x: t.x, z: t.z, s: "+" + t.gold, k: "gold" });
      }
      const near = this.heroes.filter((h) => h.alive && h.team !== t.team && dist(h, t) < 14);
      for (const h of near) this.giveXp(h, t.xp / Math.pow(near.length, 0.55));
      return;
    }
    if (t.kind === "struct") return this.structureDown(t);
    // hero
    let killer = src?.kind === "hero" ? src : null;
    const helpers = [];
    for (const [id, at] of t.hitBy) {
      if (this.time - at > 10) continue;
      const h = this.heroes.find((x) => x.id === id);
      if (h && h !== killer) helpers.push(h);
    }
    if (!killer && helpers.length) killer = helpers.sort((a, b) => t.hitBy.get(b.id) - t.hitBy.get(a.id)).shift();
    t.hitBy.clear();
    t.deaths++;
    t.order = t.target = null;
    t.empower = null;
    t.respawn = this.time + 4 + t.level * 1.1 + Math.min(8, this.time / 120);
    const worth = clamp(1 - 0.1 * (t.deaths - t.kills - 3), 0.4, 1);
    this.kills[1 - t.team]++;
    const takedown = (h, isKiller) => {
      if (isKiller) h.kills++; else h.assists++;
      h.gold += (isKiller ? 260 : 110) * worth;
      this.giveXp(h, ((80 + 20 * t.level) / (isKiller ? 1 : 1.6)) * clamp(1 + 0.15 * (t.level - h.level), 0.4, 2));
      if (this.flag(h, "reaper")) { this.heal(h, h.maxHp * 0.25); h.perm.ad += 6; h.perm.ap += 10; }
      if (this.flag(h, "verdict")) for (let i = 0; i < 3; i++) h.cds[i] = 0;
      if (this.flag(h, "rampage")) this.effect(h, "buff", 5, { ms: 0.35 });
      if (h.alive) this.recalc(h);
    };
    if (killer) takedown(killer, true);
    helpers.forEach((h) => takedown(h, false));
    this.emit({ t: "kill", victim: t, killer, src, helpers });
  }
  structureDown(s) {
    const enemy = 1 - s.team;
    for (const h of this.heroes) if (h.team === enemy) { h.gold += s.type === "tower" ? 180 : 120; this.giveXp(h, 180); }
    const tiers = this.structs[s.team];
    for (let i = 0; i < tiers.length; i++) {
      if (tiers[i].every((u) => !u.alive) && tiers[i + 1]) tiers[i + 1].forEach((u) => (u.vuln = true));
      else if (tiers[i].some((u) => u.alive)) break;
    }
    this.emit({ t: "structure", u: s });
    if (s.type === "nexus") {
      this.winner = enemy;
      this.emit({ t: "end", winner: enemy });
    }
  }
  giveXp(h, n) {
    if (h.level >= 18) return;
    h.xp += n;
    while (h.level < 18 && h.xp >= xpNeed(h.level)) {
      h.xp -= xpNeed(h.level);
      h.level++;
      if (AUG_LEVELS.includes(h.level)) h.augChoices++;
      this.recalc(h);
      this.emit({ t: "level", u: h });
    }
  }

  // ---------- augments & shop ----------
  rollOffers(h) {
    const idx = h.augIndex;
    const p = idx === 0 ? [0.5, 0.38, 0.12] : idx === 1 ? [0.3, 0.45, 0.25] : idx === 2 ? [0.15, 0.45, 0.4] : [0.05, 0.35, 0.6];
    const r = this.rand();
    const tier = r < p[0] ? 1 : r < p[0] + p[1] ? 2 : 3;
    h.offerTier = tier;
    h.offers = [];
    h.rerolls = 2;
    for (let i = 0; i < 3; i++) h.offers.push(this.drawAugment(h, tier));
  }
  drawAugment(h, tier) {
    const pool = AUGMENTS.filter((a) => a.tier === tier && !h.augs.includes(a.id) && !(h.offers || []).includes(a.id));
    return pool[Math.floor(this.rand() * pool.length)].id;
  }
  rerollAugment(h, i) {
    if (!h.offers || h.rerolls <= 0) return false;
    h.rerolls--;
    const old = h.offers[i];
    h.offers[i] = this.drawAugment(h, h.offerTier);
    if (h.offers[i] === undefined) h.offers[i] = old;
    return true;
  }
  pickAugment(h, i) {
    if (!h.offers || h.augChoices <= 0) return false;
    const a = AUG_BY_ID[h.offers[i]];
    if (!a) return false;
    h.augs.push(a.id);
    if (a.gold) h.gold += a.gold;
    h.augChoices--;
    h.augIndex++;
    h.offers = null;
    this.recalc(h);
    this.emit({ t: "augment", u: h, a });
    return true;
  }
  canShop(h) {
    return !h.alive || Math.abs(h.x - (h.team ? 1 : -1) * MAP.fountain) < 8;
  }
  buy(h, id) {
    const item = ITEM_BY_ID[id];
    if (!item || h.items.length >= 6 || h.gold < item.cost || !this.canShop(h)) return false;
    h.gold -= item.cost;
    h.items.push(id);
    this.recalc(h);
    this.emit({ t: "buy", u: h, item });
    return true;
  }
  sell(h, index) {
    const item = ITEM_BY_ID[h.items[index]];
    if (!item || !this.canShop(h)) return false;
    h.items.splice(index, 1);
    h.gold += Math.round(item.cost * 0.6);
    this.recalc(h);
    return true;
  }

  // ---------- abilities ----------
  abilityDamage(h, slot, m = 1) {
    const rank = Math.max(1, rankOf(h.level, slot));
    let base = slot === 3 ? 190 + 120 * (rank - 1) : [70, 62, 62][slot] + [34, 30, 30][slot] * (rank - 1);
    base += h.scale === "ap" ? base * 0.22 + 0.62 * h.ap : 0.5 * h.ad + 0.55 * (h.ad - h.baseAd) + 0.15 * h.ap;
    return base * m;
  }
  hitAbility(h, t, amount, o = {}) {
    if (!t.alive) return;
    let crit = false;
    if (this.flag(h, "spellCrit") && this.rand() < h.crit) { amount *= 1.5; crit = true; }
    const type = o.type || (h.scale === "ap" ? "magic" : "phys");
    this.damage(h, t, amount, type, { crit });
    if (!t.alive) return;
    this.applyCc(h, t, o.cc);
    const burn = this.flag(h, "burn");
    if (burn) this.effect(t, "burn", 3, { src: h, dps: (t.maxHp * burn) / 3 });
    const chill = this.flag(h, "chill");
    if (chill) this.effect(t, "slow", 1.5, chill);
    const sb = this.flag(h, "spellblade");
    if (sb && t.kind === "hero" && (t.st.sbAt || 0) <= this.time) {
      t.st.sbAt = this.time + 6;
      this.damage(h, t, t.maxHp * sb, "magic", { proc: true });
    }
  }
  cdOf(h, slot) {
    const o = h.kit[slot][2];
    let cd = (o.cd || BASE_CD[slot]) / (1 + h.haste / 100);
    if (slot === 3) cd *= 1 - h.ultHaste;
    return cd;
  }
  canCast(h, slot) {
    return h.alive && h.cds[slot] <= 0 && rankOf(h.level, slot) > 0 && !h.dash && h.channel <= this.time && !this.has(h, "stun");
  }
  pickTarget(h, aim, range, heroOnly) {
    const pool = this.enemiesOf(h.team, h.x, h.z, range, { minions: !heroOnly });
    if (!pool.length) return null;
    const score = (u) => hyp(u.x - aim.x, u.z - aim.z) - (u.kind === "hero" ? 2.5 : 0);
    return pool.sort((a, b) => score(a) - score(b))[0];
  }
  blinkTo(h, x, z) {
    h.x = clamp(x, -MAP.half + 1, MAP.half - 1);
    h.z = clamp(z, -MAP.width + 0.5, MAP.width - 0.5);
  }
  selfBuff(h, o, dur, withRange) {
    const v = {};
    for (const k of ["as", "ms", "ad", "dr", "vamp"]) if (o[k]) v[k === "ad" ? "adPct" : k] = o[k];
    if (withRange && o.range) v.range = o.range;
    if (o.hp) v.hpPct = o.hp;
    if (Object.keys(v).length) {
      const targets = o.allies && !o.radius ? this.alliesOf(h.team, h.x, h.z, o.allies) : [h];
      for (const a of targets) this.effect(a, "buff", dur || o.dur || 4, v);
    }
  }
  cast(h, slot, aim) {
    if (!this.canCast(h, slot)) return false;
    const [name, tpl, o] = h.kit[slot];
    const R = h.abilityRange;
    let dx = aim.x - h.x, dz = aim.z - h.z;
    let len = hyp(dx, dz);
    if (len < 0.01) { dx = Math.sin(h.face); dz = Math.cos(h.face); len = 1; }
    const ux = dx / len, uz = dz / len;
    const m = o.m ?? 1;
    const dmg = (mm = m) => this.abilityDamage(h, slot, mm);
    const color = h.scale === "ap" ? "magic" : "phys";
    const hit = (t, amount, extra = {}) => this.hitAbility(h, t, amount, { cc: o.cc, type: o.type, ...extra });
    const splash = (t, amount) => {
      if (!o.splash) return;
      this.emit({ t: "ring", x: t.x, z: t.z, r: o.splash * R, c: color });
      for (const e of this.enemiesOf(h.team, t.x, t.z, o.splash * R)) if (e !== t) hit(e, amount * 0.7);
    };
    const nova = (x, z, radius, amount, opt = {}) => {
      let list = this.enemiesOf(h.team, x, z, radius, { minions: !o.heroOnly });
      if (o.heroFirst) list = list.sort((a, b) => (b.kind === "hero") - (a.kind === "hero") || dist(a, h) - dist(b, h)).slice(0, o.heroFirst + 1);
      for (const t of list) hit(t, amount, opt);
      return list;
    };
    let ok = true;
    switch (tpl) {
      case "line": case "global": case "hook": case "pierce": {
        const isGlobal = tpl === "global";
        this.projectiles.push({
          id: this.nextId++, owner: h, team: h.team, x: h.x, z: h.z, ux, uz, color, tpl,
          speed: o.speed || (isGlobal ? 32 : tpl === "pierce" ? 22 : 19), left: isGlobal ? 130 : (o.range || 10) * R,
          radius: o.radius || (isGlobal ? 1.3 : tpl === "pierce" ? 0.9 : 0.65), pierce: tpl === "pierce" || !!o.pierce,
          heroOnly: isGlobal || !!o.heroOnly, seen: new Set(),
          onHit: (t) => {
            let amount = dmg();
            if (o.exec) amount *= 1 + (1 - t.hp / t.maxHp);
            hit(t, amount);
            splash(t, amount);
            if (o.healSelf) this.heal(h, h.maxHp * o.healSelf);
            if (tpl === "hook" && t.alive && h.alive) {
              t.x = h.x + ux * 1.6; t.z = h.z + uz * 1.6;
              this.effect(t, "stun", 0.7);
              this.emit({ t: "beam", a: h, b: t });
            }
          },
        });
        break;
      }
      case "cone": {
        const range = (o.range || 5.5) * R, half = ((o.angle || 50) * Math.PI) / 180 / 2 + 0.15;
        this.emit({ t: "cone", x: h.x, z: h.z, ang: Math.atan2(ux, uz), range, half, c: color });
        for (const t of this.enemiesOf(h.team, h.x, h.z, range)) {
          const a = Math.atan2(t.x - h.x, t.z - h.z) - Math.atan2(ux, uz);
          if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > half && dist(t, h) > 1.6) continue;
          hit(t, dmg());
          if (o.pull && t.alive) { t.x = h.x + ux * 1.7; t.z = h.z + uz * 1.7; }
        }
        if (o.healSelf) this.heal(h, h.maxHp * o.healSelf);
        break;
      }
      case "aoe": case "storm": {
        const range = (o.range || 8) * R, radius = (o.radius || 2.5) * R;
        const d = Math.min(len, range);
        const zx = o.follow ? h.x : clamp(h.x + ux * d, -MAP.half, MAP.half), zz = o.follow ? h.z : clamp(h.z + uz * d, -MAP.width, MAP.width);
        if (tpl === "aoe") {
          this.zones.push({ id: this.nextId++, kind: "aoe", x: zx, z: zz, radius, team: h.team, at: this.time + (o.delay ?? 0.6), born: this.time, color,
            fire: () => {
              if (o.jump && h.alive) this.blinkTo(h, zx, zz);
              for (const t of this.enemiesOf(h.team, zx, zz, radius)) hit(t, dmg());
            } });
          if (o.jump) { h.channel = this.time + (o.delay || 0.6); h.invuln = this.time + (o.delay || 0.6); }
        } else {
          const ticks = Math.round(o.dur / 0.5);
          this.zones.push({ id: this.nextId++, kind: "storm", x: zx, z: zz, radius, team: h.team, until: this.time + o.dur, next: this.time + 0.25, born: this.time, color, follow: o.follow ? h : null,
            tick: (z) => {
              if (z.follow && !z.follow.alive) return (z.until = 0);
              for (const t of this.enemiesOf(h.team, z.x, z.z, radius)) {
                const before = t.hp;
                hit(t, dmg() / ticks);
                if (o.drain) this.heal(h, (before - Math.max(0, t.hp)) * o.drain, true);
              }
            } });
          if (o.hp) this.selfBuff(h, { hp: o.hp }, o.dur);
        }
        break;
      }
      case "nova": {
        const radius = (o.radius || 3.5) * R;
        this.emit({ t: "ring", x: h.x, z: h.z, r: radius, c: color });
        const list = nova(h.x, h.z, radius, dmg());
        if (o.healSelf && list.length) this.heal(h, h.maxHp * o.healSelf * Math.min(3, list.length));
        this.selfBuff(h, o, o.dur || 3);
        break;
      }
      case "spin": {
        const ticks = Math.round(o.dur / 0.5), radius = (o.radius || 3) * R;
        this.zones.push({ id: this.nextId++, kind: "spin", x: h.x, z: h.z, radius, team: h.team, until: this.time + o.dur, next: this.time + 0.1, born: this.time, color, follow: h, ring: o.ring,
          tick: (z) => {
            if (!h.alive || this.has(h, "stun")) return (z.until = 0);
            for (const t of this.enemiesOf(h.team, h.x, h.z, radius, { minions: !o.heroOnly })) hit(t, dmg() / ticks);
          } });
        this.effect(h, "spin", o.dur);
        if (o.ms) this.effect(h, "buff", o.dur, { ms: o.ms });
        break;
      }
      case "dash": {
        const d = Math.min(Math.max(len, 2), (o.range || 5.5) * R);
        h.dash = { x: clamp(h.x + ux * d, -MAP.half + 1, MAP.half - 1), z: clamp(h.z + uz * d, -MAP.width + 0.5, MAP.width - 0.5), speed: 24,
          done: () => {
            const radius = (o.radius || 2) * R;
            this.emit({ t: "ring", x: h.x, z: h.z, r: radius, c: color });
            nova(h.x, h.z, radius, dmg());
          } };
        this.selfBuff(h, o, o.dur);
        break;
      }
      case "blink": {
        const d = Math.min(len, (o.range || 4.5) * R);
        this.emit({ t: "blink", x: h.x, z: h.z });
        this.blinkTo(h, h.x + ux * d, h.z + uz * d);
        this.emit({ t: "blink", x: h.x, z: h.z });
        if (o.m) { this.emit({ t: "ring", x: h.x, z: h.z, r: 2.6, c: color }); nova(h.x, h.z, 2.6, dmg()); }
        if (o.emp) { h.empower = { m: o.emp, slot, until: this.time + 5 }; h.atkCd = 0; }
        if (o.shield) this.shield(h, this.shieldAmount(h, slot, o.shield), 4);
        this.selfBuff(h, o, o.dur);
        break;
      }
      case "target": case "execute": {
        const t = this.pickTarget(h, aim, (o.range || 6) * R + 0.5, tpl === "execute");
        if (!t) { ok = false; break; }
        if (o.dashTo) {
          const a = Math.atan2(t.x - h.x, t.z - h.z);
          this.emit({ t: "blink", x: h.x, z: h.z });
          this.blinkTo(h, t.x - Math.sin(a) * 1.4, t.z - Math.cos(a) * 1.4);
        } else this.emit({ t: "beam", a: h, b: t, c: color });
        let amount = dmg();
        if (tpl === "execute") amount *= 1 + Math.min(1, (1 - t.hp / t.maxHp) * 1.3);
        const wasAlive = t.alive;
        hit(t, amount);
        splash(t, amount);
        if (o.shield) this.shield(h, this.shieldAmount(h, slot, o.shield), 3);
        if (o.healSelf) this.heal(h, h.maxHp * o.healSelf);
        if (o.gainHp && wasAlive && !t.alive) { h.perm.hp += o.gainHp; this.recalc(h); }
        this.selfBuff(h, o, o.dur);
        h.target = t.alive ? t : h.target;
        break;
      }
      case "buff": case "steroid": {
        this.selfBuff(h, o, o.dur, true);
        if (tpl === "steroid") {
          this.heal(h, h.maxHp * 0.12);
          this.emit({ t: "ring", x: h.x, z: h.z, r: 2.5, c: "gold" });
          if (o.knock) for (const t of this.enemiesOf(h.team, h.x, h.z, o.knock)) this.effect(t, "stun", 0.8);
        }
        break;
      }
      case "empower": {
        h.empower = { m, slot, cc: o.cc, splash: o.splash, type: o.type, until: this.time + 6 };
        h.atkCd = 0;
        this.effect(h, "buff", 2.5, { ms: 0.25 });
        break;
      }
      case "shield": {
        const amount = this.shieldAmount(h, slot, m);
        let targets = [h];
        if (o.allies) {
          const allies = this.alliesOf(h.team, h.x, h.z, o.allies).filter((a) => a !== h);
          if (o.lowest) { const low = allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (low && low.hp / low.maxHp < h.hp / h.maxHp) targets = [low]; }
          else targets.push(...allies);
        }
        for (const a of targets) this.shield(a, amount, o.dur || 3);
        if (o.novaM) { this.emit({ t: "ring", x: targets[0].x, z: targets[0].z, r: 4, c: "gold" }); for (const t of this.enemiesOf(h.team, targets[0].x, targets[0].z, 4)) hit(t, dmg(o.novaM)); }
        break;
      }
      case "heal": {
        const rank = rankOf(h.level, slot);
        const amount = (50 + 35 * rank + 0.45 * h.ap + 0.05 * h.maxHp) * m;
        const targets = o.self ? [h] : this.alliesOf(h.team, h.x, h.z, 7);
        for (const a of targets) this.heal(a, a === h || o.big ? amount : amount * 0.7);
        this.emit({ t: "ring", x: h.x, z: h.z, r: o.self ? 2 : 7, c: "heal" });
        if (o.ms) this.effect(h, "buff", 3, { ms: o.ms });
        break;
      }
      case "requiem": {
        h.channel = this.time + 3;
        const targets = this.heroes.filter((e) => e.team !== h.team && e.alive);
        for (const t of targets) this.emit({ t: "mark", u: t, dur: 3 });
        this.timers.push({ at: this.time + 3, fn: () => {
          if (!h.alive) return;
          for (const t of this.heroes) if (t.team !== h.team && t.alive) { this.emit({ t: "bolt", x: t.x, z: t.z, r: 1.5 }); hit(t, dmg()); }
        } });
        break;
      }
    }
    if (!ok) return false;
    h.face = Math.atan2(ux, uz);
    h.cdMax[slot] = this.cdOf(h, slot);
    h.cds[slot] = h.cdMax[slot];
    if (slot < 3 && this.rand() < this.flag(h, "echo")) { h.cds[slot] = 0.4; this.emit({ t: "text", x: h.x, z: h.z, s: "回响!", k: "gold" }); }
    this.emit({ t: "cast", u: h, slot, tpl, name });
    return true;
  }
  shieldAmount(h, slot, m) {
    return (60 + 30 * rankOf(h.level, slot) + 0.4 * h.ap + 0.07 * h.maxHp) * m;
  }
  summoner(h, i, aim) {
    const s = h.sums[i];
    if (!h.alive || s.cd > 0 || this.has(h, "stun") || h.channel > this.time) return false;
    if (s.id === "flash") {
      let dx = aim.x - h.x, dz = aim.z - h.z;
      const len = hyp(dx, dz) || 1, d = Math.min(len, 4.8);
      this.emit({ t: "blink", x: h.x, z: h.z });
      this.blinkTo(h, h.x + (dx / len) * d, h.z + (dz / len) * d);
      this.emit({ t: "blink", x: h.x, z: h.z });
      h.dash = null;
    } else {
      for (const a of [h, ...this.alliesOf(h.team, h.x, h.z, 8).filter((x) => x !== h).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp).slice(0, 1)]) {
        this.heal(a, 90 + 15 * h.level + a.maxHp * 0.15);
        this.effect(a, "buff", 1.5, { ms: 0.3 });
      }
      this.emit({ t: "ring", x: h.x, z: h.z, r: 3, c: "heal" });
    }
    s.cd = s.max * (1 - h.sumHaste);
    return true;
  }

  // ---------- attacks ----------
  attack(u, t) {
    u.atkCd = 1 / (u.as || 1);
    u.attacks = (u.attacks || 0) + 1;
    if (u.kind !== "struct") u.face = Math.atan2(t.x - u.x, t.z - u.z);
    const ranged = u.range >= 3;
    this.missiles.push({ id: this.nextId++, src: u, tgt: t, x: u.x, z: u.z, speed: ranged ? (u.kind === "struct" ? 16 : 24) : 0, delay: ranged ? 0 : 0.16, ranged });
    this.emit({ t: "attack", u, target: t });
  }
  attackHit(u, t) {
    if (!t.alive) return;
    if (u.kind === "struct") {
      const lone = !this.enemiesOf(u.team, u.x, u.z, u.range, { heroes: false }).length;
      let amount = (175 + 10 * (this.time / 60)) * (lone ? 1.3 : 1);
      if (t.kind === "hero") { amount *= 1 + Math.min(1.2, u.ramp * 0.3); u.ramp++; }
      else if (t.type !== "super") amount = Math.max(amount, t.maxHp * 0.4);
      return void this.damage(u, t, amount, "phys", { show: true });
    }
    if (u.kind === "minion") return void this.damage(u, t, u.ad, "phys");
    let amount = u.ad, crit = false;
    if (t.kind === "struct") return void this.damage(u, t, u.ad + 0.3 * u.ap, "phys", { show: true });
    if (this.rand() < u.crit) { amount *= u.critDmg; crit = true; }
    const emp = u.empower;
    if (emp && emp.until >= this.time) {
      u.empower = null;
      const extra = this.abilityDamage(u, emp.slot, emp.m);
      this.emit({ t: "ring", x: t.x, z: t.z, r: emp.splash || 1.4, c: "gold" });
      this.hitAbility(u, t, extra, { cc: emp.cc, type: emp.type });
      if (emp.splash) for (const e of this.enemiesOf(u.team, t.x, t.z, emp.splash)) if (e !== t) this.hitAbility(u, e, extra * 0.7, {});
    }
    this.damage(u, t, amount, "phys", { crit });
    const oh = this.flag(u, "onHit");
    if (oh && t.alive) this.damage(u, t, 15 + t.hp * oh, "magic", { proc: true });
    if (this.flag(u, "tempo")) { u.st.tempo = Math.min(8, (u.st.tempo || 0) + 1); u.st.tempoUntil = this.time + 4; }
    if (this.flag(u, "lightning") && u.attacks % 3 === 0) {
      const chain = [t, ...this.enemiesOf(u.team, t.x, t.z, 5).filter((e) => e !== t).slice(0, 2)];
      let prev = u;
      for (const e of chain) { this.emit({ t: "beam", a: prev, b: e, c: "bolt" }); this.damage(u, e, 45 + 0.25 * u.ap + 0.2 * u.ad, "magic", { proc: true }); prev = e; }
    }
    if (t.kind === "hero" && t.alive && this.flag(t, "thorns")) this.damage(t, u, 20 + 0.1 * t.armor, "magic", { proc: true });
  }

  // ---------- minions ----------
  spawnWave() {
    this.wave++;
    const min = this.time / 60;
    for (const team of [0, 1]) {
      const s = team ? 1 : -1;
      const superWave = this.structs[1 - team][2][0].alive === false;
      const list = ["melee", "melee", "melee", "caster", "caster", "caster"];
      if (this.wave % 3 === 0) list.push("cannon");
      if (superWave) list.unshift("super");
      list.forEach((type, i) => {
        const d = { melee: [470 + 24 * min, 13 + 0.9 * min, 1.5, 0.8, 21, 58], caster: [290 + 16 * min, 23 + 1.4 * min, 5.6, 0.67, 15, 30],
          cannon: [900 + 45 * min, 40 + 2 * min, 6.2, 0.6, 45, 90], super: [1700 + 90 * min, 150 + 6 * min, 1.7, 0.85, 45, 95] }[type];
        this.units.push({
          id: this.nextId++, kind: "minion", type, team, x: s * (49 + i * 0.9), z: -s * (((i % 3) - 1) * 1.6 + (type === "caster" ? 0.4 : 0)), r: type === "super" ? 0.75 : type === "cannon" ? 0.65 : 0.45,
          hp: d[0], maxHp: d[0], ad: d[1], range: d[2], as: d[3], gold: d[4], xp: d[5], armor: type === "super" ? 60 : 0, mr: type === "super" ? 30 : 0,
          ms: 3.25, alive: true, fx: [], shields: [], atkCd: this.rand() * 0.6, target: null, face: team ? -Math.PI / 2 : Math.PI / 2, laneZ: -s * ((i % 3) - 1) * 1.8, st: {},
        });
      });
    }
  }
  stepMinion(u, dt) {
    if (this.has(u, "stun")) return;
    let t = u.target;
    if (!t || !t.alive || dist(t, u) > 9 || (t.kind === "struct" && !t.vuln)) {
      t = null;
      let best = 7.5;
      for (const e of this.units) {
        if (!e.alive || e.team === u.team || (e.kind === "struct" && !e.vuln)) continue;
        const d = dist(e, u) - e.r + (e.kind === "hero" ? 1.5 : 0);
        if (d < best) { best = d; t = e; }
      }
      u.target = t;
    }
    const dir = u.team ? -1 : 1;
    if (t) {
      const d = dist(t, u);
      if (d <= u.range + t.r + 0.2) { if (u.atkCd <= 0) this.attack(u, t); return; }
      this.moveToward(u, t.x, t.z, dt);
    } else this.moveToward(u, u.x + dir * 4, u.laneZ, dt);
  }
  moveToward(u, x, z, dt) {
    const dx = x - u.x, dz = z - u.z, d = hyp(dx, dz);
    if (d < 0.05) return true;
    const slow = this.has(u, "slow");
    const step = u.ms * (1 - (slow ? Math.min(0.8, slow.v) : 0)) * dt;
    u.face = Math.atan2(dx, dz);
    u.moving = true;
    if (step >= d) { u.x = x; u.z = z; return true; }
    u.x += (dx / d) * step;
    u.z += (dz / d) * step;
    return false;
  }

  // ---------- heroes ----------
  stepHero(h, dt) {
    for (let i = 0; i < 4; i++) if (h.cds[i] > 0) h.cds[i] -= dt;
    for (const s of h.sums) if (s.cd > 0) s.cd -= dt;
    if (!h.alive) {
      if (this.time >= h.respawn) this.respawn(h);
      return;
    }
    h.gold += 7 * h.goldMult * dt;
    this.giveXp(h, 7.5 * dt * (1 + 0.2 * Math.max(0, this.topLevel - h.level - 1)));
    if (h.st.tempo && h.st.tempoUntil < this.time) h.st.tempo = 0;
    const fx = (h.team ? 1 : -1) * MAP.fountain;
    if (Math.abs(h.x - fx) < 7) this.heal(h, h.maxHp * 0.14 * dt, true);
    else this.heal(h, h.maxHp * h.regenPct * dt * (this.time - h.lastCombat > 5 ? 2 : 1), true);
    const bw = this.flag(h, "bulwark");
    if (bw && (h.st.bulwarkAt || 0) <= this.time) { h.st.bulwarkAt = this.time + 12; this.shield(h, h.maxHp * bw, 12); }
    if (h.dash) {
      const done = this.moveDash(h, dt);
      if (done) { const fn = h.dash.done; h.dash = null; fn(); }
      return;
    }
    if (this.has(h, "stun") || h.channel > this.time) return;
    const o = h.order;
    let t = o?.type === "attack" ? o.target : null;
    if (t && (!t.alive || (t.kind === "struct" && !t.vuln))) { t = null; h.order = null; }
    if (o?.type === "move") {
      if (this.moveToward(h, o.x, o.z, dt)) h.order = null;
      return;
    }
    if (!t && !o) {
      // 待机时自动攻击附近敌人
      t = h.target && h.target.alive && dist(h.target, h) < h.range + 2.5 ? h.target : null;
      if (!t) {
        let best = 1e9;
        for (const e of this.enemiesOf(h.team, h.x, h.z, h.range + 1.2, { structs: true })) {
          const d = dist(e, h) + (e.kind === "hero" ? -3 : 0);
          if (d < best) { best = d; t = e; }
        }
      }
    }
    h.target = t;
    if (!t) return;
    const d = dist(t, h);
    if (d <= h.range + t.r + h.r * 0.5) {
      h.face = Math.atan2(t.x - h.x, t.z - h.z);
      if (h.atkCd <= 0) this.attack(h, t);
    } else if (o || d < h.range + 3) this.moveToward(h, t.x, t.z, dt);
  }
  moveDash(h, dt) {
    const dx = h.dash.x - h.x, dz = h.dash.z - h.z, d = hyp(dx, dz), step = h.dash.speed * dt;
    h.face = Math.atan2(dx, dz);
    if (step >= d) { h.x = h.dash.x; h.z = h.dash.z; return true; }
    h.x += (dx / d) * step;
    h.z += (dz / d) * step;
    return false;
  }
  respawn(h) {
    const s = h.team ? 1 : -1;
    h.alive = true;
    this.recalc(h);
    h.hp = h.maxHp;
    h.x = s * (MAP.fountain - 1);
    h.z = (this.rand() * 2 - 1) * 3;
    h.invuln = this.time + 1.5;
    h.order = h.target = null;
    this.emit({ t: "respawn", u: h });
  }

  // ---------- bots ----------
  botThink(h) {
    const b = h.bot;
    if (h.augChoices > 0) {
      if (!h.offers) this.rollOffers(h);
      const bad = BAD_FOR[h.scale];
      let pick = h.offers.findIndex((id) => !bad.includes(id));
      this.pickAugment(h, pick < 0 ? 0 : pick);
    }
    if (this.canShop(h) && h.items.length < 6) {
      const tag = h.cls === "tank" ? "tank" : h.scale;
      const wants = ITEMS.filter((i) => i.cost >= 2400 && !h.items.includes(i.id) && (i.tags.includes(tag) || (h.items.length >= 3 && h.cls !== "mage" && h.cls !== "marksman" && i.tags.includes("tank"))));
      const affordable = wants.filter((i) => i.cost <= h.gold);
      if (affordable.length) this.buy(h, affordable[Math.floor(this.rand() * affordable.length)].id);
    }
    if (!h.alive || h.dash || h.channel > this.time) return;
    const dir = h.team ? -1 : 1, hpPct = h.hp / h.maxHp;
    const foes = this.heroes.filter((e) => e.alive && e.team !== h.team);
    const nearFoes = foes.filter((e) => dist(e, h) < 9);
    const nearAllies = this.heroes.filter((a) => a.alive && a.team === h.team && dist(a, h) < 9);
    const fountainX = -dir * MAP.fountain;
    // summoners
    if (hpPct < 0.3 && nearFoes.length && h.sums[1].cd <= 0) this.summoner(h, 1, h);
    if (hpPct < 0.16 && nearFoes.some((e) => dist(e, h) < 4.5) && h.sums[0].cd <= 0) this.summoner(h, 0, { x: h.x - dir * 6, z: h.z });
    if (hpPct < 0.25) b.retreat = true;
    if (b.retreat) {
      if (hpPct > 0.75) b.retreat = false;
      else {
        const relic = this.relics.filter((r) => r.alive && (r.x - h.x) * dir < 4 && hyp(r.x - h.x, r.z - h.z) < 22 && !this.enemyTowerNear(h.team, r.x, r.z))
          .sort((a, c) => hyp(a.x - h.x, a.z - h.z) - hyp(c.x - h.x, c.z - h.z))[0];
        h.order = relic ? { type: "move", x: relic.x, z: relic.z } : { type: "move", x: fountainX, z: 0 };
        this.botDefend(h, nearFoes);
        return;
      }
    }
    // tower safety
    const tower = this.units.find((u) => u.alive && u.kind === "struct" && u.attacks && u.team !== h.team && dist(u, h) < u.range + 1.5);
    const covered = (x, z) => this.units.some((u) => u.alive && u.kind === "struct" && u.attacks && u.team !== h.team && hyp(u.x - x, u.z - z) < u.range + 0.6);
    const tanking = (tw) => tw && this.units.some((u) => u.alive && u.kind === "minion" && u.team === h.team && dist(u, tw) < tw.range - 0.5);
    if (tower && (tower.target === h || !tanking(tower)) && !(tower.hp < 400)) {
      h.order = { type: "move", x: h.x - dir * 6, z: h.z };
      this.botDefend(h, nearFoes);
      return;
    }
    const ownTower = this.units.some((u) => u.alive && u.kind === "struct" && u.attacks && u.team === h.team && dist(u, h) < u.range - 1);
    const wideFoes = foes.filter((e) => dist(e, h) < 13).length, wideAllies = this.heroes.filter((a) => a.alive && a.team === h.team && dist(a, h) < 11).length;
    if ((nearFoes.length >= nearAllies.length + 2 && hpPct < 0.65) || (wideFoes > wideAllies && !ownTower && (h.x - fountainX) * dir > 12)) {
      h.order = { type: "move", x: h.x - dir * 7, z: b.lane };
      this.botDefend(h, nearFoes);
      return;
    }
    // target selection
    const acquire = Math.max(h.range, 5) + 4.5;
    let target = null, best = -1e9;
    for (const e of foes) {
      const d = dist(e, h);
      if (d > acquire) continue;
      if (covered(e.x, e.z) && !tanking(this.towerAt(h.team, e.x, e.z)) && e.hp / e.maxHp > 0.25) continue;
      const score = 2 - e.hp / e.maxHp - d * 0.06 + (h.target === e ? 0.2 : 0);
      if (score > best) { best = score; target = e; }
    }
    if (!target) {
      let bestD = 1e9;
      for (const e of this.units) {
        if (!e.alive || e.team === h.team || e.kind === "hero") continue;
        if (e.kind === "struct" && (!e.vuln || (e.attacks ? !tanking(e) : covered(e.x, e.z) && !tanking(this.towerAt(h.team, e.x, e.z))))) continue;
        if (e.kind === "minion" && covered(e.x, e.z) && !tanking(this.towerAt(h.team, e.x, e.z))) continue;
        const d = dist(e, h) - (e.kind === "struct" ? 3 : 0) + (e.kind === "minion" ? (e.hp / e.maxHp) * 2 : 0);
        if (d < bestD && dist(e, h) < h.range + 7) { bestD = d; target = e; }
      }
    }
    if (target) {
      h.order = { type: "attack", target };
      // 远程英雄保持距离
      if (h.range >= 3 && target.kind === "hero" && dist(target, h) < h.range * 0.55 && h.atkCd > 0.25) h.order = { type: "move", x: h.x - dir * 2.5, z: h.z };
      this.botCast(h, target, nearFoes, nearAllies);
    } else {
      // 跟随兵线推进
      let front = -dir * 44;
      for (const u of this.units) if (u.alive && u.kind === "minion" && u.team === h.team) front = dir > 0 ? Math.max(front, u.x) : Math.min(front, u.x);
      let x = front - dir * (h.range >= 3 ? 3.5 : 0.8);
      const next = this.units.filter((u) => u.alive && u.kind === "struct" && u.attacks && u.team !== h.team).sort((a, c) => (a.x - c.x) * dir)[0];
      if (next && !tanking(next)) x = dir > 0 ? Math.min(x, next.x - next.range - 1.5) : Math.max(x, next.x + next.range + 1.5);
      if (Math.abs(x - h.x) > 1 || Math.abs(b.lane - h.z) > 1.5) h.order = { type: "move", x, z: b.lane };
      else h.order = null;
      if (hpPct < 0.6) this.botSupport(h, nearAllies);
    }
  }
  towerAt(team, x, z) {
    return this.units.find((u) => u.alive && u.kind === "struct" && u.attacks && u.team !== team && hyp(u.x - x, u.z - z) < u.range + 0.6);
  }
  enemyTowerNear(team, x, z) {
    return !!this.towerAt(team, x, z);
  }
  botSupport(h, allies) {
    for (let s = 0; s < 4; s++) {
      const [, tpl, o] = h.kit[s];
      if (!this.canCast(h, s)) continue;
      if (tpl === "heal" && (h.hp / h.maxHp < 0.6 || allies.some((a) => a.hp / a.maxHp < 0.5))) return this.cast(h, s, h);
    }
  }
  botDefend(h, foes) {
    const near = foes.filter((e) => dist(e, h) < 6).sort((a, b) => dist(a, h) - dist(b, h))[0];
    const dir = h.team ? -1 : 1;
    for (let s = 0; s < 4; s++) {
      const [, tpl, o] = h.kit[s];
      if (!this.canCast(h, s)) continue;
      if (tpl === "heal" || tpl === "shield") return this.cast(h, s, h);
      if (!near) continue;
      if ((tpl === "blink" || tpl === "dash") && !o.dashTo) return this.cast(h, s, { x: h.x - dir * 8, z: h.z });
      if (tpl === "buff" && (o.ms || o.dr)) return this.cast(h, s, h);
      if (o.cc && ["line", "nova", "cone", "aoe", "hook", "pierce"].includes(tpl) && dist(near, h) < (o.range || o.radius || 4)) return this.cast(h, s, near);
    }
  }
  botCast(h, target, foes, allies) {
    const R = h.abilityRange, isHero = target.kind === "hero";
    if (target.kind === "struct") return;
    if (!isHero && (foes.length || this.rand() > 0.3)) return;
    const d = dist(target, h);
    const lowAlly = allies.some((a) => a.hp / a.maxHp < 0.55);
    for (let s = 3; s >= 0; s--) {
      if (!this.canCast(h, s)) continue;
      const [, tpl, o] = h.kit[s];
      if (!isHero && (s === 3 || ["hook", "global", "execute", "requiem", "steroid", "shield", "heal", "blink", "dash"].includes(tpl))) continue;
      let go = false, aim = target;
      switch (tpl) {
        case "line": case "pierce": case "hook": go = d < (o.range || 10) * R * 0.85; break;
        case "cone": go = d < (o.range || 5.5) * R * 0.9; break;
        case "aoe": case "storm": go = o.follow ? d < (o.radius || 3) * R * 0.85 : d < ((o.range || 8) + (o.radius || 2.5) * 0.4) * R; break;
        case "nova": case "spin": go = d < (o.radius || 3) * R * 0.85; break;
        case "dash": go = d < (o.range || 5.5) * R + 1 && d > 2 && h.hp / h.maxHp > 0.45 && (h.cls !== "marksman" || target.hp / target.maxHp < 0.3); break;
        case "blink": go = h.range < 3 ? d < (o.range || 4.5) * R + h.range && d > h.range + 1 && h.hp / h.maxHp > 0.5 : !!(o.emp || o.as) && d < h.range + 1;
          if (go && h.range >= 3) aim = { x: h.x + (h.team ? 1 : -1) * 2, z: h.z + (h.z > 0 ? -2 : 2) };
          if (go && o.range > 10 && d > 16) go = false; break;
        case "target": go = d < (o.range || 6) * R && (!o.dashTo || h.hp / h.maxHp > 0.4); break;
        case "execute": go = d < (o.range || 6) * R && (target.hp / target.maxHp < 0.5 || h.hp / h.maxHp < 0.4); break;
        case "buff": go = d < h.range + 2.5 || (o.dr && h.hp / h.maxHp < 0.6); break;
        case "steroid": go = isHero && d < h.range + 3; break;
        case "empower": go = d < h.range + 1.5; break;
        case "shield": go = this.time - h.lastCombat < 1.5 && (h.hp / h.maxHp < 0.75 || lowAlly) && (!o.lowest || lowAlly || h.hp / h.maxHp < 0.4); break;
        case "heal": go = h.hp / h.maxHp < 0.6 || lowAlly; break;
        case "global": { const far = this.heroes.filter((e) => e.alive && e.team !== h.team && Math.abs(e.z - h.z) < 3 && (o.exec ? e.hp / e.maxHp < 0.5 : dist(e, h) < 25)); go = far.length > 0; if (go) aim = far[0]; break; }
        case "requiem": go = this.heroes.some((e) => e.alive && e.team !== h.team && e.hp < this.abilityDamage(h, s, o.m) * 0.6) && !foes.some((e) => dist(e, h) < 6); break;
      }
      if (go && this.cast(h, s, aim)) return;
    }
  }

  // ---------- main loop ----------
  step(dt) {
    if (this.winner !== null) return;
    this.time += dt;
    const now = this.time;
    if (now >= this.nextWave) { this.nextWave += 20; this.spawnWave(); }
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.timers[i].at <= now) this.timers.splice(i, 1)[0].fn();
    for (const r of this.relics) {
      if (!r.alive) { if (now >= r.respawn) r.alive = true; continue; }
      for (const h of this.heroes) {
        if (h.alive && h.hp < h.maxHp * 0.97 && hyp(h.x - r.x, h.z - r.z) < 1.5) {
          r.alive = false;
          r.respawn = now + 40;
          this.heal(h, 90 + 12 * h.level + h.maxHp * 0.16);
          this.emit({ t: "ring", x: r.x, z: r.z, r: 2, c: "heal" });
          break;
        }
      }
    }
    // 交替遍历方向，避免先手方在同一帧内总是占便宜
    const order = this.units.slice();
    if ((this.tick = (this.tick || 0) + 1) & 1) order.reverse();
    for (const u of order) {
      if (!u.alive) { if (u.kind === "hero") this.stepHero(u, dt); continue; }
      u.moving = false;
      if (u.atkCd > 0) u.atkCd -= dt;
      if (u.fx.length) {
        let changed = false;
        for (const e of u.fx) {
          if (e.type === "burn") this.damage(e.v.src, u, e.v.dps * dt, "magic", { proc: true });
          if (e.until <= now) changed = true;
        }
        if (changed && u.alive) { const hadBuff = u.fx.some((e) => e.type === "buff" && e.until <= now); u.fx = u.fx.filter((e) => e.until > now); if (hadBuff && u.kind === "hero") this.recalc(u); }
        if (!u.alive) continue;
      }
      if (u.shields.length) u.shields = u.shields.filter((s) => s.until > now);
      if (u.kind === "hero") {
        if (u.bot && (u.bot.think -= dt) <= 0) { u.bot.think = [0.45, 0.25, 0.14][this.difficulty]; this.botThink(u); }
        this.stepHero(u, dt);
      } else if (u.kind === "minion") this.stepMinion(u, dt);
      else if (u.attacks) this.stepTower(u);
    }
    this.stepFountains(dt);
    this.stepMissiles(dt);
    this.stepProjectiles(dt);
    this.stepZones();
    this.separate();
    if ((this.recalcT -= dt) <= 0) {
      this.recalcT = 0.25;
      this.topLevel = 1;
      for (const h of this.heroes) { if (h.alive) this.recalc(h); this.topLevel = Math.max(this.topLevel, h.level); }
    }
    if (this.units.length > 40 && Math.floor(now) !== Math.floor(now - dt)) this.units = this.units.filter((u) => u.alive || u.kind !== "minion");
  }
  stepTower(u) {
    let t = u.target;
    const inRange = (e) => e.alive && dist(e, u) <= u.range + e.r;
    const aggro = this.heroes.find((h) => h.team !== u.team && h.aggroUntil > this.time && inRange(h));
    if (aggro && t?.kind !== "hero") t = aggro;
    if (!t || !inRange(t) || t.invuln > this.time) {
      const pool = this.enemiesOf(u.team, u.x, u.z, u.range);
      t = pool.filter((e) => e.kind === "minion").sort((a, b) => dist(a, u) - dist(b, u))[0] || pool.sort((a, b) => dist(a, u) - dist(b, u))[0] || null;
      u.ramp = 0;
    }
    u.target = t;
    if (t && u.atkCd <= 0) { u.as = 1.05; this.attack(u, t); }
  }
  stepFountains(dt) {
    for (const h of this.heroes) {
      if (!h.alive) continue;
      const ex = (h.team ? -1 : 1) * MAP.fountain;
      if (Math.abs(h.x - ex) < 6.5) this.damage(null, h, h.maxHp * 0.35 * dt + 60 * dt, "true");
    }
  }
  stepMissiles(dt) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      if (!m.tgt.alive || !m.src) { this.missiles.splice(i, 1); continue; }
      if (m.ranged) {
        const dx = m.tgt.x - m.x, dz = m.tgt.z - m.z, d = hyp(dx, dz), step = m.speed * dt;
        if (step < d) { m.x += (dx / d) * step; m.z += (dz / d) * step; continue; }
      } else if ((m.delay -= dt) > 0) continue;
      this.missiles.splice(i, 1);
      this.attackHit(m.src, m.tgt);
    }
  }
  stepProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      let move = Math.min(p.speed * dt, p.left);
      const steps = Math.max(1, Math.ceil(move / Math.max(0.3, p.radius)));
      let dead = false;
      for (let s = 0; s < steps && !dead; s++) {
        p.x += (p.ux * move) / steps;
        p.z += (p.uz * move) / steps;
        for (const t of this.enemiesOf(p.team, p.x, p.z, p.radius, { minions: !p.heroOnly })) {
          if (p.seen.has(t.id)) continue;
          p.seen.add(t.id);
          this.emit({ t: "hit", x: t.x, z: t.z, c: p.color });
          p.onHit(t);
          if (!p.pierce) { dead = true; break; }
        }
      }
      p.left -= move;
      if (dead || p.left <= 0.01) this.projectiles.splice(i, 1);
    }
  }
  stepZones() {
    const now = this.time;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      if (z.follow) { z.x = z.follow.x; z.z = z.follow.z; }
      if (z.kind === "aoe") {
        if (now >= z.at) { this.zones.splice(i, 1); this.emit({ t: "boom", x: z.x, z: z.z, r: z.radius, c: z.color }); z.fire(); }
      } else {
        if (now >= z.next) { z.next += 0.5; z.tick(z); }
        if (now >= z.until) this.zones.splice(i, 1);
      }
    }
  }
  separate() {
    const list = this.units;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || (a.kind === "struct" && b.kind === "struct")) continue;
        const dx = b.x - a.x, dz = b.z - a.z, min = (a.r + b.r) * 0.9;
        if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
        const d = hyp(dx, dz);
        if (d >= min) continue;
        const nx = d > 0.001 ? dx / d : 1, nz = d > 0.001 ? dz / d : 0, push = min - d;
        const wa = a.kind === "struct" || a.dash ? 0 : b.kind === "struct" || b.dash ? 1 : 0.5;
        if (!a.dash && a.kind !== "struct") { a.x -= nx * push * wa; a.z -= nz * push * wa; }
        if (!b.dash && b.kind !== "struct") { b.x += nx * push * (1 - wa); b.z += nz * push * (1 - wa); }
      }
      if (a.kind !== "struct") {
        a.z = clamp(a.z, -MAP.width + a.r * 0.5, MAP.width - a.r * 0.5);
        a.x = clamp(a.x, -MAP.half + 0.5, MAP.half - 0.5);
      }
    }
  }

  // ---------- player commands ----------
  cmdMove(x, z) {
    const h = this.player;
    if (!h?.alive) return;
    h.order = { type: "move", x: clamp(x, -MAP.half + 0.5, MAP.half - 0.5), z: clamp(z, -MAP.width + 0.3, MAP.width - 0.3) };
    h.target = null;
  }
  cmdAttack(u) {
    const h = this.player;
    if (h?.alive && u?.alive && u.team !== h.team) h.order = { type: "attack", target: u };
  }
  cmdStop() {
    if (this.player) this.player.order = this.player.target = null;
  }
}
