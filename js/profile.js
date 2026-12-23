"use strict";
// Long-term progress kept in this browser: rank, records, achievements and
// the player's favourite little legend / arena. Rank also sets bot strength.
const RANKS = [
  { name: "黑铁", short: "铁", color: "#8a8078" }, { name: "青铜", short: "铜", color: "#c88a54" }, { name: "白银", short: "银", color: "#b8ccd8" }, { name: "黄金", short: "金", color: "#ffcf5a" },
  { name: "铂金", short: "铂", color: "#5ae0c0" }, { name: "钻石", short: "钻", color: "#7ab0ff" }, { name: "大师", short: "师", color: "#d08aff" }, { name: "王者", short: "王", color: "#ff8a5a" },
];
const LP = [45, 32, 22, 12, -8, -16, -24, -32];
const ACHIEVEMENTS = {
  first: { name: "初出茅庐", desc: "完成第一场对局" },
  champion: { name: "吃鸡！", desc: "获得一次第一名" },
  triple: { name: "三连冠", desc: "连续三场进入前四" },
  star3: { name: "三星闪耀", desc: "合成一名三星英雄" },
  star3x3: { name: "满天星斗", desc: "单局合成三名三星英雄" },
  bigdamage: { name: "一骑当千", desc: "单场战斗一名英雄造成 10000 伤害" },
  comeback: { name: "绝地翻盘", desc: "生命不高于 20 时夺得第一" },
  portals: { name: "门的旅人", desc: "体验过 6 种命运之门" },
  legends: { name: "百变弈士", desc: "使用过 5 位不同的弈士" },
  kills: { name: "屠龙勇士", desc: "累计击败 500 名敌人" },
  gold: { name: "登上金座", desc: "段位达到黄金" },
  king: { name: "王者归来", desc: "段位达到王者" },
};
const Profile = {
  KEY: "jcc-profile-v1",
  data: { legend: "bubble", arena: "auto", quality: "auto", lp: 100, games: 0, wins: 0, top4: 0, kills: 0, streak: 0, best: 0, portals: [], legends: [], got: [] },
  load() {
    try { Object.assign(this.data, JSON.parse(localStorage.getItem(this.KEY)) || {}); } catch {}
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch {} },
  set(key, value) { this.data[key] = value; this.save(); },
  tier() { return Math.min(RANKS.length - 1, Math.floor(this.data.lp / 100)); },
  rank() {
    const t = this.tier();
    return { ...RANKS[t], tier: t, lp: t === RANKS.length - 1 ? this.data.lp - t * 100 : this.data.lp % 100, top: t === RANKS.length - 1 };
  },
  // Settles one finished match exactly once.
  finish(g) {
    if (g.settled) return g.result || null;
    g.settled = true;
    const d = this.data, before = this.rank(), delta = LP[Math.max(0, Math.min(7, g.rank - 1))];
    // The lowest tier only ever climbs, so newcomers can learn safely.
    const change = before.tier === 0 ? Math.max(0, delta) : delta;
    d.lp = Math.max(0, d.lp + change);
    d.games++;
    d.kills += g.stats?.kills || 0;
    if (g.rank === 1) d.wins++;
    if (g.rank <= 4) { d.top4++; d.streak++; } else d.streak = 0;
    d.best = Math.max(d.best, g.stats?.best || 0);
    if (g.portal && !d.portals.includes(g.portal)) d.portals.push(g.portal);
    if (g.tactician && !d.legends.includes(g.tactician)) d.legends.push(g.tactician);
    const s = g.stats || {}, tier = this.tier(), pass = {
      first: true, champion: g.rank === 1, triple: d.streak >= 3, star3: s.star3 >= 1, star3x3: s.star3 >= 3, bigdamage: s.best >= 10000, comeback: g.rank === 1 && g.hp <= 20,
      portals: d.portals.length >= 6, legends: d.legends.length >= 5, kills: d.kills >= 500, gold: tier >= 3, king: tier >= 7,
    };
    const fresh = Object.keys(pass).filter((k) => pass[k] && !d.got.includes(k));
    d.got.push(...fresh);
    this.save();
    return { delta: change, from: before.name, to: this.rank().name, promoted: tier > before.tier, fresh };
  },
};
Profile.load();
