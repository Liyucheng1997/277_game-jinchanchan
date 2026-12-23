"use strict";
// 时空狂想 · flagship rule set. The core loop (shop, bench, traits, items,
// auto-battle, eight players) is untouched; these systems make every match ask
// different questions: a tactician with a battle order, a portal rule, ley
// lines on the board, augments, encounters, stage bounties and boss forges.
GameVersions.names.rhapsody = "时空狂想";
MODE_INFO.rhapsody = {
  name: "时空狂想", kicker: "RHAPSODY · 主玩法", tagline: "每一局都不一样",
  desc: "带上你的小小英雄，用「弈士号令」亲手扭转战局；穿过命运之门决定本局规则，抢占元素地脉，叠加海克斯强化，闯过奇遇、悬赏与首领宝藏。",
  features: "8 位弈士 · 9 扇命运之门 · 80 种强化 · 奇遇与悬赏",
};

// order.target: none | cell (any hex) | ally (one of your pieces)
const TACTICIANS = {
  bubble: { name: "泡泡", title: "河灵", glyph: "💧", color: "#3aa8f0",
    order: { name: "潮汐恩泽", target: "none", desc: "全队回复 20% 最大生命并解除控制。" },
    gift: { name: "涓流", desc: "每隔一个回合获得 1 次免费刷新。" } },
  ember: { name: "焰尾", title: "火狐", glyph: "🔥", color: "#f07a2c",
    order: { name: "陨火", target: "cell", desc: "选择落点，0.9 秒后陨石砸落，对周围一格造成 [130+90×阶段] 魔法伤害并眩晕 1.2 秒。" },
    gift: { name: "余烬", desc: "击败弈士额外获得 1 金币，三连胜起改为 2 金币。" } },
  frost: { name: "霜帽", title: "冰原企鹅", glyph: "❄️", color: "#5a9ad8",
    order: { name: "极寒号角", target: "none", desc: "敌方全体减速 45%，持续 4 秒，并失去 20 法力。" },
    gift: { name: "精打细算", desc: "利息上限 +1，每个阶段开始获得 3 金币。" } },
  shade: { name: "影爪", title: "暗影猫", glyph: "🌙", color: "#8a5ad8",
    order: { name: "影遁", target: "ally", desc: "选择一名友军：1.5 秒不可选取，获得 60 法力，并在 6 秒内攻速 +40%。" },
    gift: { name: "顺手牵羊", desc: "击败弈士时有 35% 概率复制对手一名英雄（一星）。" } },
  pebble: { name: "石宝", title: "小魔像", glyph: "🪨", color: "#8f9aa4",
    order: { name: "磐石壁垒", target: "none", desc: "全队获得 18% 最大生命的护盾，持续 5 秒。" },
    gift: { name: "皮糙肉厚", desc: "每次失利少损失 2 点生命，并获得 1 金币。" } },
  sprout: { name: "芽芽", title: "林间精灵", glyph: "🌱", color: "#6ab84a",
    order: { name: "古树降临", target: "cell", desc: "在落点召唤一名树精，嘲讽周围敌人。树精的生命随阶段成长。" },
    gift: { name: "丰收", desc: "每个野怪回合额外获得 1 件基础装备。" } },
  gear: { name: "齿轮", title: "发条蟹", glyph: "⚙️", color: "#c8924a",
    order: { name: "超频", target: "none", desc: "全队攻击速度 +45%，持续 4 秒。" },
    gift: { name: "巧匠", desc: "每合成 3 件成装，获得 1 件基础装备。" } },
  nova: { name: "星羽", title: "星界幼龙", glyph: "✨", color: "#7a6af0",
    order: { name: "星界引力", target: "cell", desc: "将落点三格内的敌人拉拢到一起，造成 [60+45×阶段] 魔法伤害并眩晕 0.8 秒。" },
    gift: { name: "观星者", desc: "每次强化可多重随 1 次，开局获得 4 点经验。" } },
};
const tacticianText = (s, stage) => s.replace(/\[(\d+)\+(\d+)×阶段\]/g, (_, a, b) => Number(a) + Number(b) * Math.max(1, stage));

// Rules shared by all eight players for the whole match.
const PORTALS = {
  golden: { name: "黄金国度", glyph: "👑", color: "#ffd060", desc: "每个阶段开始时，所有弈士获得 8 金币。" },
  forge: { name: "神匠之门", glyph: "⚒️", color: "#ff9a5a", desc: "第 2、3、4 阶段开始时，神匠让所有弈士从四件成装中挑选一件。" },
  prism: { name: "棱彩秘境", glyph: "💎", color: "#d88aff", desc: "所有海克斯强化都是棱彩强化。" },
  dragon: { name: "龙之巢穴", glyph: "🐉", color: "#ff6a4a", desc: "每个阶段末的野怪由巨龙与先锋镇守，战利品翻倍。" },
  ley: { name: "元素地脉", glyph: "🌋", color: "#6affd0", desc: "地脉数量 +3，且效果提升 60%。站位就是一切。" },
  emblem: { name: "纹章殿堂", glyph: "🛡️", color: "#7ab8ff", desc: "开局获得 1 个随机纹章与 1 个金铲铲。" },
  lucky: { name: "幸运赌场", glyph: "🎰", color: "#ff7ac8", desc: "每次刷新商店有 25% 概率出现一张免费的幸运牌。" },
  titan: { name: "巨神之地", glyph: "🗿", color: "#c8b08a", desc: "弈士生命提升到 130，所有英雄最大生命 +15%。" },
  heroes: { name: "群英荟萃", glyph: "⚔️", color: "#9aff8a", desc: "开局额外获得一名 2 费英雄与一名 3 费英雄。" },
};
const LEYS = {
  fire: { name: "烈焰地脉", color: "#ff7a3a", desc: "伤害 +20%", apply: (u, k) => (u.amp += 0.2 * k) },
  tide: { name: "潮汐地脉", color: "#4ab0ff", desc: "开战 +30 法力，每秒回复 3 法力", apply: (u, k) => { u.mana = Math.min(u.manaMax, u.mana + 30 * k); u.regen += 3 * k; } },
  earth: { name: "大地地脉", color: "#d8a850", desc: "最大生命 +25%", apply: (u, k) => { const n = u.maxHp * 0.25 * k; u.maxHp += n; u.hp += n; } },
  wind: { name: "疾风地脉", color: "#7affc0", desc: "攻击速度 +30%", apply: (u, k) => (u.asBonus += 0.3 * k) },
  moon: { name: "月光地脉", color: "#c89aff", desc: "全能吸血 +22%", apply: (u, k) => (u.vamp += 0.22 * k) },
};

// ---------- additional augments ----------
const cheap = (u, c) => HEROES[u.heroId]?.cost === c;
Object.assign(AUGMENTS, {
  lucky7: { tier: 1, name: "幸运七", desc: "每第 7 次刷新商店，获得 7 金币。", onRoll: (g) => { g.luck7 = (g.luck7 || 0) + 1; if (g.luck7 % 7 === 0) { g.gold += 7; UI.toast("幸运七！+7 金币"); AudioFX.play("chest"); } } },
  solace: { tier: 1, name: "败者食尘", desc: "每次败给弈士，获得 2 金币和 1 次免费刷新。", onLose: (g) => { g.gold += 2; g.extraRolls = (g.extraRolls || 0) + 1; } },
  opening: { tier: 1, name: "先发制人", desc: "开战前 6 秒，全队攻击速度 +35%。", combat: (u, e) => e.effect(u, "haste", 6, 0.35, "opening") },
  parting: { tier: 1, name: "临别赠礼", desc: "友军阵亡时爆炸，对相邻敌人造成其 25% 最大生命的魔法伤害。", flag: "parting" },
  copier: { tier: 1, name: "复制机", desc: "获得你最强的 3 费以下英雄的一星复制。", now: () => Rhapsody.copyBest(3) },
  commoner: { tier: 1, name: "平民之光", desc: "1 费英雄 +40% 最大生命，伤害 +22%。", combat: (u) => { if (cheap(u, 1)) { u.maxHp *= 1.4; u.hp = u.maxHp; u.amp += 0.22; } } },
  angel: { tier: 2, name: "守护天使", desc: "每场战斗首名阵亡的友军，1.5 秒后以 50% 生命复活。", flag: "angel" },
  laststand: { tier: 2, name: "背水一战", desc: "你的生命不高于 45 时，全队伤害 +22%，减伤 10%。", combat: (u, e, mod) => { if ((mod?.hp ?? 100) <= 45) { u.amp += 0.22; u.reduce += 0.1; } } },
  middle: { tier: 2, name: "中坚力量", desc: "2 费与 3 费英雄 +25% 最大生命，伤害 +12%。", combat: (u) => { if (cheap(u, 2) || cheap(u, 3)) { u.maxHp *= 1.25; u.hp = u.maxHp; u.amp += 0.12; } } },
  solo: { tier: 2, name: "孤胆英雄", desc: "你装备最多的英雄 +45% 最大生命，伤害 +25%。", team: (team) => { const u = team.filter((t) => t.heroId).sort((a, b) => b.items.length - a.items.length || b.star - a.star)[0]; if (u) { u.maxHp *= 1.45; u.hp = u.maxHp; u.amp += 0.25; } } },
  storm: { tier: 2, name: "雷霆连锁", desc: "普攻有 18% 概率释放闪电，弹射 3 名敌人，造成 [45+30×阶段] 魔法伤害。", flag: "storm" },
  timewarp: { tier: 2, name: "时光加速", desc: "随机一名一星上阵英雄升至二星。", now: () => Rhapsody.promote(1) },
  marshal: { tier: 2, name: "号令大师", desc: "弈士号令每场战斗可以释放 2 次。", only: "rhapsody", flag: "marshal" },
  reaper: { tier: 3, name: "收割者", desc: "生命低于 14% 的敌人会被直接处决。", flag: "reaper" },
  scholar: { tier: 3, name: "学识渊博", desc: "立即获得 6 点经验，此后每回合额外获得 3 点经验。", now: (g) => { Game.giveXp(6); g.bonusXp = (g.bonusXp || 0) + 3; } },
  egg: { tier: 3, name: "黄金龙蛋", desc: "6 个回合后孵化：30 金币与 2 件成装。", now: (g) => (g.egg = 6) },
  legion: { tier: 3, name: "天降神兵", desc: "获得一名二星 3 费英雄与 4 金币。", now: (g) => { g.gold += 4; Rhapsody.giveStar2(3); } },
  spoils: { tier: 3, name: "战利品", desc: "每次击败弈士，获得 1 件随机基础装备（每阶段最多 3 件）。", onWin: (g) => { const s = stageOf(g.round); if (g.spoilStage !== s) { g.spoilStage = s; g.spoilCount = 0; } if (g.spoilCount++ < 3) Modes.giveComponents(1); } },
});
// Trait crests: only offered when the player already leans towards the trait.
for (const t of Object.values(GameVersions.originalTraits)) {
  if (t.thresholds.length < 2 || t.id === "r11") continue;
  AUGMENTS["crest_" + t.id] = { tier: 2, name: t.name + "之徽", trait: t.id, bonus: 1, icon: t.icon, desc: `「${t.name}」羁绊人数永久 +1，并获得一名${t.name}英雄。`, now: () => Rhapsody.giveTrait(t.id) };
  AUGMENTS["crown_" + t.id] = { tier: 3, name: t.name + "之冠", trait: t.id, bonus: 2, icon: t.icon, desc: `「${t.name}」羁绊人数永久 +2，并获得 1 件随机基础装备。`, now: () => Modes.giveComponents(1) };
}

// ---------- encounters ----------
const ENCOUNTERS = {
  merchant: { name: "流浪商人", glyph: "🛒", color: "#ffc86a", intro: "“便宜卖了，过了这村就没这店。”", options: () => {
    const list = Rhapsody.items(2).map((id) => ({ name: ITEMS[id].name, icon: ITEMS[id].icon, item: id, desc: `花费 11 金币购买。${ITEMS[id].desc}`, can: G.gold >= 11, act: ["buyItem", id, 11] }));
    return [...list, { name: "讨价还价", glyph: "🤝", desc: "什么都不买，商人塞给你 1 件基础装备。", act: ["components", 1] }]; } },
  abyss: { name: "深渊契约", glyph: "👁️", color: "#c06aff", intro: "黑暗中有声音低语：力量总有代价。", options: () => [
    { name: "以血铸器", glyph: "🗡️", desc: "失去 12 点生命，获得 1 件随机成装。", can: G.hp > 12, act: ["bloodItem", 12] },
    { name: "以血换金", glyph: "💰", desc: "失去 9 点生命，获得 18 金币。", can: G.hp > 9, act: ["bloodGold", 9, 18] },
    { name: "转身离开", glyph: "🚪", desc: "保持本心，获得 4 金币。", act: ["gold", 4] }] },
  dice: { name: "命运骰子", glyph: "🎲", color: "#ff7a9a", intro: "骰子已经在转了，你敢下注吗？", options: () => [
    { name: "豪赌", glyph: "🔥", desc: "50% 概率获得 26 金币；50% 概率失去一半金币。", act: ["gamble"] },
    { name: "小注怡情", glyph: "🎲", desc: "掷两枚骰子，获得点数之和的金币（2–12）。", act: ["roll2"] },
    { name: "只看不赌", glyph: "🍵", desc: "获得 6 点经验。", act: ["xp", 6] }] },
  spring: { name: "时光之泉", glyph: "⛲", color: "#6ad8ff", intro: "泉水倒映着你未曾走过的路。", options: () => [
    { name: "时光加速", glyph: "⏩", desc: "随机一名一星上阵英雄升至二星。", act: ["promote", 1] },
    { name: "知识之水", glyph: "📘", desc: "获得 10 点经验。", act: ["xp", 10] },
    { name: "生命之水", glyph: "❤️", desc: "回复 15 点生命。", act: ["hp", 15] }] },
  mirror: { name: "镜中倒影", glyph: "🪞", color: "#a8e0ff", intro: "镜子里站着另一支队伍。", options: () => [
    { name: "伸手触碰", glyph: "👥", desc: "获得你最强的 4 费以下英雄的一星复制。", act: ["copy", 4] },
    { name: "召唤强者", glyph: "🌟", desc: "获得一名随机 4 费英雄。", act: ["heroes", 4, 1] },
    { name: "集结同伴", glyph: "🤼", desc: "获得三名随机 2 费英雄。", act: ["heroes", 2, 3] }] },
  market: { name: "精灵集市", glyph: "🎪", color: "#9aff8a", intro: "集市只开这一晚，挑一样带走吧。", options: () => [
    { name: "一叠兑换券", glyph: "🎟️", desc: "获得 6 次免费刷新（本回合有效）。", act: ["rolls", 6] },
    { name: "零件礼包", glyph: "🧰", desc: "获得 2 件基础装备。", act: ["components", 2] },
    { name: "金币扑满", glyph: "🐷", desc: "获得 11 金币。", act: ["gold", 11] }] },
  duel: { name: "决斗之约", glyph: "🤺", color: "#ff9a5a", intro: "下一位对手向你下了战书。", options: () => [
    { name: "接受决斗", glyph: "⚔️", desc: "下一场对弈士战斗获胜得 20 金币；落败额外失去 8 点生命。", act: ["duel", 20, 8] },
    { name: "谨慎应战", glyph: "🛡️", desc: "下一场对弈士战斗获胜得 8 金币。", act: ["duel", 8, 0] },
    { name: "婉言谢绝", glyph: "🕊️", desc: "获得 1 件基础装备。", act: ["components", 1] }] },
};
const ENCOUNTER_ROUNDS = [8, 22, 26, 33]; // 2-5, 4-5, 5-2, 6-2

// ---------- stage bounties ----------
const QUESTS = {
  wins: { name: "势如破竹", desc: "本阶段击败弈士 3 次", goal: 3, reward: { gold: 8, comps: 1 } },
  traits: { name: "众志成城", desc: "同时激活 4 种羁绊", goal: 4, reward: { gold: 6, comps: 1 }, live: () => Object.entries(Game.traits()).filter(([t, n]) => tierOf(t, n)).length },
  stars: { name: "精兵强将", desc: "拥有 3 名二星以上英雄", goal: 3, reward: { gold: 10 }, live: () => Game.refs().filter((r) => r.unit.star > 1).length },
  carry: { name: "一骑当千", desc: "单场战斗一名英雄造成大量伤害", goal: 2500, reward: { gold: 5, comps: 1 }, scale: true },
  survive: { name: "毫发无伤", desc: "一场对弈士胜利中存活 4 名以上英雄", goal: 4, reward: { gold: 9 }, best: true },
  rolls: { name: "搜牌大师", desc: "本阶段刷新商店 8 次", goal: 8, reward: { gold: 9 } },
  saver: { name: "富甲一方", desc: "同时持有 50 金币", goal: 50, reward: { xp: 10 }, live: () => G.gold },
  craft: { name: "能工巧匠", desc: "让英雄总共佩戴 4 件成装", goal: 4, reward: { gold: 10 }, live: () => Game.refs().reduce((n, r) => n + r.unit.items.filter((i) => ITEMS[i].recipe.length).length, 0) },
  tier: { name: "登峰造极", desc: "让任意羁绊达到第 2 档", goal: 2, reward: { gold: 6, comps: 1 }, live: () => Math.max(0, ...Object.entries(Game.traits()).map(([t, n]) => tierOf(t, n))) },
};

const Rhapsody = {
  on() { return Modes.is("rhapsody"); },
  items(n) { return Modes.sample(Object.keys(ITEMS).filter((id) => ITEMS[id].recipe.length && !EMBLEMS[id] && !["2044", "2036", "2047", "2048"].includes(id)), n); },

  // ---------- lifecycle ----------
  onNewGame(g) {
    const ids = Object.keys(TACTICIANS);
    const pick = typeof Profile !== "undefined" && TACTICIANS[Profile.data.legend] ? Profile.data.legend : "bubble";
    g.tactician = pick;
    const others = Modes.sample(ids.filter((i) => i !== pick), 7);
    g.bots.forEach((b, i) => (b.tactician = others[i % others.length]));
    g.queue = [];
    g.ley = {};
    g.crafted = 0;
    g.quest = null;
    this.enqueue(g, { kind: "portal", options: Modes.sample(Object.keys(PORTALS), 3) });
    if (pick === "nova") g.lateXp = 4;
  },
  enqueue(g, c) {
    if (!g.choice) g.choice = c;
    else (g.queue ??= []).push(c);
  },
  next() { G.choice = G.queue?.shift() || null; if (G.choice) UI.choiceOpened?.(); },

  pickPortal(i) {
    const id = G.choice?.kind === "portal" && G.choice.options[i];
    if (!PORTALS[id]) return false;
    G.portal = id;
    if (id === "titan") { G.maxHp = G.hp = 130; for (const b of G.bots) b.hp = 130; }
    if (id === "emblem") { G.items.push(rand(Object.keys(EMBLEMS)), "1008"); for (const b of G.bots) b.gift = 1; }
    if (id === "heroes") { for (const c of [2, 3]) { const h = Game.reserve(c); if (h) Game.putUnit(Game.unit(h)); } for (const b of G.bots) for (const c of [2, 3]) { const h = Game.reserve(c); if (h) b.roster.push(Game.unit(h)); } }
    AudioFX.play("portal");
    UI.toast(`命运之门 · ${PORTALS[id].name}`);
    this.next();
    UI.render();
    Game.save();
    return true;
  },

  // Called at the start of every preparation phase.
  onPrepare() {
    const r = G.round, stage = stageOf(r), step = stepOf(r), t = G.tactician;
    if (G.preparedRound === r) return;
    G.preparedRound = r;
    if (t === "bubble" && r % 2 === 0) G.freeRolls++;
    if (G.lateXp && r >= 1) { Game.giveXp(G.lateXp); G.lateXp = 0; }
    if (step === 1 && stage >= 2) this.openStage(stage);
    if (AUGMENT_ROUNDS.includes(r)) {
      const keep = G.choice; G.choice = null;
      Modes.offerAugments(G.portal === "prism" ? 3 : undefined);
      G.choice.rerolls = t === "nova" ? 2 : 1;
      const c = G.choice;
      if (keep) { G.choice = keep; G.queue.push(c); }
      for (const b of G.bots) if (b.hp > 0) Modes.botAugment(b, c.tier);
    }
    if (r === 15) {
      this.enqueue(G, { kind: "anomaly", options: Modes.sample(Object.keys(ANOMALIES), 3), pick: null });
      for (const b of G.bots) if (b.hp > 0) Modes.botAnomaly(b);
    }
    if (ENCOUNTER_ROUNDS.includes(r)) this.encounter();
    if (step === 1 && stage >= 3) this.forge(`第 ${stage - 1} 阶段首领宝藏`);
    if (G.choice) UI.choiceOpened?.();
  },
  openStage(stage) {
    // Ley lines move every stage, so formations have to move with them.
    const boost = G.portal === "ley", n = Math.min(3, stage - 1) + (boost ? 3 : 0);
    const cells = Modes.sample(Hex.cells().filter((p) => p.y >= 4).map(Hex.key), n), kinds = Object.keys(LEYS);
    G.ley = {};
    const order = Modes.sample(kinds, kinds.length);
    cells.forEach((k, i) => (G.ley[k] = order[i % order.length]));
    if (G.portal === "golden") { G.gold += 8; for (const b of G.bots) b.gold += 8; }
    if (G.portal === "forge" && stage <= 4) { this.forge("神匠之门"); for (const b of G.bots) if (b.hp > 0) this.botItem(b); }
    if (G.tactician === "frost") G.gold += 3;
    const pool = Object.keys(QUESTS).filter((q) => q !== G.quest?.id && !G.doneQuests?.includes(q));
    const id = rand(pool.length ? pool : Object.keys(QUESTS));
    G.quest = { id, stage, value: 0, goal: QUESTS[id].scale ? [0, 0, 2500, 5000, 8000, 12000, 16000][Math.min(6, stage)] : QUESTS[id].goal, done: false };
    UI.stageOpened?.(stage);
  },
  forge(title) { this.enqueue(G, { kind: "forge", title, options: this.items(4) }); },
  encounter() {
    const seen = G.seenEvents ??= [], id = rand(Object.keys(ENCOUNTERS).filter((e) => !seen.includes(e)));
    if (!id) return;
    seen.push(id);
    this.enqueue(G, { kind: "event", event: id, options: ENCOUNTERS[id].options() });
  },
  pickForge(i) {
    const id = G.choice?.kind === "forge" && G.choice.options[i];
    if (!id) return false;
    G.items.push(id);
    AudioFX.play("craft");
    UI.toast(`获得 ${ITEMS[id].name}`);
    this.next(); UI.render(); Game.save();
    return true;
  },
  pickEvent(i) {
    const o = G.choice?.kind === "event" && G.choice.options[i];
    if (!o || o.can === false) return false;
    const [verb, a, b] = o.act;
    let msg = o.name, sound = "pick";
    // The choice is settled first so rewards may queue another one.
    this.next();
    switch (verb) {
      case "buyItem": if (G.gold < b) return false; G.gold -= b; G.items.push(a); msg = `购得 ${ITEMS[a].name}`; sound = "craft"; break;
      case "components": Modes.giveComponents(a); msg = `获得 ${a} 件基础装备`; sound = "item"; break;
      case "bloodItem": { G.hp -= a; const id = this.items(1)[0]; G.items.push(id); msg = `生命 -${a} · 获得 ${ITEMS[id].name}`; sound = "craft"; break; }
      case "bloodGold": G.hp -= a; G.gold += b; msg = `生命 -${a} · 获得 ${b} 金币`; sound = "chest"; break;
      case "gold": G.gold += a; msg = `获得 ${a} 金币`; sound = "chest"; break;
      case "gamble": if (Math.random() < 0.5) { G.gold += 26; msg = "赢了！获得 26 金币"; sound = "win"; } else { const l = Math.floor(G.gold / 2); G.gold -= l; msg = `输了……失去 ${l} 金币`; sound = "lose"; } break;
      case "roll2": { const x = 1 + Math.floor(Math.random() * 6), y = 1 + Math.floor(Math.random() * 6); G.gold += x + y; msg = `掷出 ${x} + ${y}，获得 ${x + y} 金币`; sound = "chest"; break; }
      case "xp": Game.giveXp(a); msg = `获得 ${a} 点经验`; sound = "levelup"; break;
      case "hp": G.hp = Math.min(G.maxHp, G.hp + a); msg = `回复 ${a} 点生命`; sound = "heal"; break;
      case "promote": msg = this.promote(a) ? "时光加速！" : "没有一星上阵英雄，改为获得 8 金币"; if (msg.startsWith("没有")) G.gold += 8; break;
      case "copy": if (!this.copyBest(a)) { G.gold += 6; msg = "镜中空无一物，改为获得 6 金币"; } break;
      case "heroes": Modes.giveHeroes(a, b); Game.claimRewards(); break;
      case "rolls": G.freeRolls += a; msg = `获得 ${a} 次免费刷新`; break;
      case "duel": G.duel = { win: a, lose: b }; msg = "战书已接下"; sound = "battle"; break;
    }
    AudioFX.play(sound);
    UI.toast(`${ENCOUNTERS[G.seenEvents.at(-1)]?.name || "奇遇"} · ${msg}`);
    UI.render(); Game.save();
    return true;
  },
  // Resolve everything the player left open when the timer runs out.
  resolveAll() {
    for (let i = 0; G.choice && i < 12; i++) {
      const c = G.choice;
      if (c.kind === "portal") this.pickPortal(0);
      else if (c.kind === "forge") this.pickForge(0);
      else if (c.kind === "event") this.pickEvent(c.options.length - 1);
      else if (c.kind === "augment") Modes.pickAugment(0);
      else if (c.kind === "anomaly") { const t = Modes.anomalyTargets()[0]; if (!t || !Modes.applyAnomaly(c.pick ?? 0, t.unit.uid)) this.next(); }
      else this.next();
    }
  },

  // ---------- rewards ----------
  giveTrait(t) {
    const list = Object.values(HEROES).filter((h) => h.traits.includes(t) && h.cost <= Math.max(2, Math.min(4, stageOf(G.round))) && G.pool[h.id] > 0), h = rand(list);
    if (h) { G.pool[h.id]--; Game.putUnit(Game.unit(h.id)); }
  },
  copyBest(cost) {
    const best = Game.refs().map((r) => r.unit).filter((u) => HEROES[u.heroId].cost <= cost && G.pool[u.heroId] > 0).sort((a, b) => Game.strength(b) - Game.strength(a))[0];
    if (!best) return false;
    G.pool[best.heroId]--;
    Game.putUnit(Game.unit(best.heroId));
    return true;
  },
  // Raising a star consumes two more copies from the shared pool.
  promote(n) {
    let ok = 0;
    for (let i = 0; i < n; i++) {
      const u = rand(Object.values(G.board).filter((x) => x.star === 1 && G.pool[x.heroId] >= 2));
      if (!u) break;
      G.pool[u.heroId] -= 2;
      u.star = 2;
      Arena(`fresh`, u);
      Game.combine(u.heroId);
      ok++;
    }
    if (ok) AudioFX.play("star2");
    return ok > 0;
  },
  giveStar2(cost) {
    const h = rand(Object.values(HEROES).filter((x) => x.cost === cost && G.pool[x.id] >= 3));
    if (!h) return;
    G.pool[h.id] -= 3;
    const u = Game.unit(h.id);
    u.star = 2;
    Game.putUnit(u);
  },
  botItem(b) {
    const u = Game.botArmy(b).filter((x) => x.items.length < 3).sort((x, y) => HEROES[y.heroId].cost - HEROES[x.heroId].cost)[0];
    if (u) u.items.push(this.items(1)[0]);
  },

  // ---------- bounties ----------
  track(id, value, add = false) {
    const q = G.quest;
    if (!q || q.done || q.id !== id) return;
    q.value = add ? q.value + value : Math.max(q.value, value);
    this.checkQuest();
  },
  checkQuest() {
    const q = G?.quest;
    if (!q || q.done || !this.on()) return;
    const def = QUESTS[q.id];
    if (def.live) q.value = def.live();
    if (q.value < q.goal) return;
    q.done = true;
    (G.doneQuests ??= []).push(q.id);
    const r = def.reward;
    if (r.gold) G.gold += r.gold;
    if (r.comps) Modes.giveComponents(r.comps);
    if (r.xp) Game.giveXp(r.xp);
    AudioFX.play("quest");
    UI.toast(`悬赏完成 · ${def.name}：${this.rewardText(r)}`);
  },
  rewardText(r) { return [r.gold && `${r.gold} 金币`, r.comps && `${r.comps} 件基础装备`, r.xp && `${r.xp} 经验`].filter(Boolean).join(" + "); },

  // ---------- battle hooks ----------
  mods(owner) {
    const me = owner === -1, src = me ? G : owner, stage = stageOf(G.round);
    if (!src) return {};
    const flags = Modes.flags(src);
    return {
      stage, bonus: Modes.traitBonus(src), titan: G.portal === "titan",
      ley: me ? G.ley : null, leyCount: me ? 0 : Object.keys(G.ley || {}).length, leyPower: G.portal === "ley" ? 1.6 : 1,
      order: src.tactician ? { id: src.tactician, charges: flags.marshal ? 2 : 1, manual: me } : null,
    };
  },
  wave(r) {
    if (G?.portal !== "dragon" || stepOf(r) !== 7 || r < 4) return null;
    const s = stageOf(r), power = [0, 0, 0.42, 0.75, 1.15, 1.7, 2.4][Math.min(6, s)];
    return [{ creepId: "dragon", star: 1, mult: power, items: [], x: s >= 3 ? 4 : 3, y: 1 }, ...(s >= 3 ? [{ creepId: "herald", star: 1, mult: power * 0.38, items: [], x: 1, y: 3 }] : [])];
  },
  afterBattle({ win, pvp, engine, enemy }) {
    const t = G.tactician, notes = [];
    if (pvp) {
      if (win) {
        this.track("wins", 1, true);
        this.track("survive", engine.units.filter((u) => u.side === 0 && u.heroId && u.alive && !u.clone).length);
        if (t === "ember") { const n = G.streak >= 3 ? 2 : 1; G.gold += n; notes.push(`余烬 +${n}`); }
        if (t === "shade" && enemy && Math.random() < 0.35) {
          const u = rand(Game.botArmy(enemy).filter((x) => G.pool[x.heroId] > 0));
          if (u) { G.pool[u.heroId]--; Game.putUnit(Game.unit(u.heroId)); notes.push(`顺手牵来 ${HEROES[u.heroId].name}`); }
        }
      } else if (t === "pebble") { G.gold += 1; }
      if (G.duel) { if (win) { G.gold += G.duel.win; notes.push(`决斗胜利 +${G.duel.win} 金币`); } else if (G.duel.lose) { G.hp = Math.max(0, G.hp - G.duel.lose); notes.push(`决斗落败 -${G.duel.lose} 生命`); } G.duel = null; }
    } else {
      if (t === "sprout") { Modes.giveComponents(1); notes.push("丰收 +1 装备"); }
      if (G.portal === "dragon" && stepOf(G.round) === 7 && win && G.loot) { G.loot.gold *= 2; G.loot.items.push(...Modes.randomComponents(2)); }
    }
    const top = Math.max(0, ...engine.units.filter((u) => u.side === 0 && u.heroId).map((u) => u.damage));
    this.track("carry", Math.round(top));
    return notes.length ? " · " + notes.join(" · ") : "";
  },
  onRoll() {
    this.track("rolls", 1, true);
    if (G.portal === "lucky" && Math.random() < 0.25) { const list = G.shop.map((id, i) => (id ? i : -1)).filter((i) => i >= 0); G.luckyOffer = rand(list) ?? -1; } else G.luckyOffer = -1;
  },
  onCraft() {
    if (!this.on()) return;
    G.crafted = (G.crafted || 0) + 1;
    if (G.tactician === "gear" && G.crafted % 3 === 0) { Modes.giveComponents(1); UI.toast("巧匠 · 获得 1 件基础装备"); }
  },
};
// Tiny bridge so rule code can hint the renderer without depending on it.
function Arena(what, unit) { if (typeof window !== "undefined" && window.Arena3D?.ready3d && what === "fresh") window.Arena3D.fresh.add(unit); }

// ---------- battle orders, resolved inside the shared simulation ----------
const Orders = {
  source(side) { return { side, fid: -1 - side, items: [], traits: [], tiers: {}, effects: [], stacks: {}, amp: 0, vamp: 0, crit: 0, critD: 1.4, damage: 0, healing: 0, def: {}, star: 1, orderSource: true }; },
  aim(E, side, id) {
    const foes = E.alive(1 - side), team = E.alive(side);
    if (id === "shade") return team.filter((u) => u.heroId).sort((a, b) => b.damage - a.damage || Game.strength?.(b) - Game.strength?.(a))[0];
    if (id === "sprout") return foes.sort((a, b) => Math.min(...team.map((t) => Hex.distance(a, t))) - Math.min(...team.map((t) => Hex.distance(b, t))))[0];
    const r = id === "nova" ? 3 : 1;
    return foes.sort((a, b) => E.near(b, foes, r).length - E.near(a, foes, r).length)[0];
  },
  cast(E, side, at) {
    const o = E.orders?.[side];
    if (!o || o.charges <= 0 || E.done) return false;
    const def = TACTICIANS[o.id], stage = Math.max(1, E.mods[side]?.stage || 1), team = E.alive(side), foes = E.alive(1 - side);
    let unit = null;
    if (def.order.target === "ally") { unit = at ? team.filter((u) => u.x === at.x && u.y === at.y)[0] || team.sort((a, b) => Hex.distance(a, at) - Hex.distance(b, at))[0] : this.aim(E, side, o.id); if (!unit) return false; }
    else if (def.order.target === "cell") { at ??= this.aim(E, side, o.id); if (!at) return false; at = { x: at.x, y: at.y }; }
    o.charges--;
    o.last = E.time;
    const src = this.source(side), hurt = (list, n) => list.forEach((t) => E.damageTo(src, t, n, "magic", { secondary: true }));
    E.emit("command", { id: o.id, side, at, unit, delay: 0.9 });
    switch (o.id) {
      case "bubble": for (const u of team) { u.effects = u.effects.filter((e) => !["stun", "root", "slow"].includes(e.type)); E.heal(u, u.maxHp * 0.2); } break;
      case "ember": E.schedule(0.9, () => { const hit = E.near(at, E.alive(1 - side), 1); hurt(hit, 130 + 90 * stage); hit.forEach((t) => E.effect(t, "stun", 1.2)); }); break;
      case "frost": for (const u of foes) { E.effect(u, "slow", 4, 0.45, "order"); u.mana = Math.max(0, u.mana - 20); } break;
      case "shade": E.effect(unit, "untargetable", 1.5); E.effect(unit, "haste", 6, 0.4, "order"); unit.mana = Math.min(unit.manaMax, unit.mana + 60); break;
      case "pebble": for (const u of team) E.shield(u, u.maxHp * 0.18, 5); break;
      case "sprout": { const p = E.freeNear(at); if (p) { const t = E.make({ creepId: "treant", mult: [0, 0.6, 1, 1.7, 2.6, 3.6, 4.6][Math.min(6, stage)] }, side, p); t.tiers = {}; E.addUnit(t); E.emit("spawn", { unit: t }); E.near(p, foes, 2).forEach((f) => (f.target = t)); } break; }
      case "gear": for (const u of team) E.effect(u, "haste", 4, 0.45, "order"); break;
      case "nova": { const hit = E.near(at, foes, 3); for (const f of hit.sort((a, b) => Hex.distance(a, at) - Hex.distance(b, at))) if (!E.has(f, "ccImmune") && Hex.distance(f, at) > 1) { const p = E.freeNear(at); if (p && Hex.distance(p, at) < Hex.distance(f, at)) { const from = { x: f.x, y: f.y }; f.x = p.x; f.y = p.y; E.emit("dash", { unit: f, from, to: p }); } } E.schedule(0.45, () => { hurt(hit.filter((f) => f.alive), 60 + 45 * stage); hit.forEach((f) => E.effect(f, "stun", 0.8)); }); break; }
    }
    return true;
  },
  // Bots decide on their own; a player who never presses still gets the effect.
  step(E) {
    for (const side of [0, 1]) {
      const o = E.orders?.[side];
      if (!o || o.charges <= 0) continue;
      o.at ??= o.manual ? 16 : 2.5 + E.rng() * 4;
      if (E.time < o.at) continue;
      const low = E.alive(side).some((u) => u.hp < u.maxHp * 0.65);
      if (!o.manual && ["bubble", "pebble"].includes(o.id) && !low && E.time < 9) continue;
      if (this.cast(E, side, null)) o.at = E.time + 6; else o.at = E.time + 1;
    }
  },
};
CREEPS.treant = { id: "treant", name: "远古树精", hp: 1500, atk: 70, armor: 45, mr: 45, range: 1, aspeed: 0.6, color: "#6ab84a" };
