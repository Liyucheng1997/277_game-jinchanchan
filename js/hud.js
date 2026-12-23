"use strict";
// v2 presentation layer: battle feedback, choices, legends, menu and results.
const STAGE_THEMES = ["verdant", "verdant", "verdant", "frost", "ember", "astral"];
const STAGE_TITLES = ["", "启程", "林境交锋", "霜月试炼", "熔心决战", "星穹终局", "无尽星海"];
const ATTACK_SOUND = { arrow: "bow", bullet: "gun", orb: "zap", card: "card", shuriken: "throw", spin: "throw", axe: "throw", slash: "slash" };
const HEAVY = new Set(["Blitzcrank", "Vi", "Poppy", "Braum", "Volibear", "Chogath", "Gnar", "Sejuani", "Wukong", "TahmKench", "Mordekaiser"]);
const BOT_LINES = {
  win: ["承让承让～", "这波经济我赚麻了", "再来！", "你的站位有点意思", "嘿嘿，三星在路上了", "基操，勿六", "今晚吃鸡的是我"],
  lose: ["啊？这也能输", "让你一回合", "下把我就成型了", "你开挂了吧！", "我只差一张牌……", "记住你了", "好强，学到了"],
  low: ["别打我了，去打第一！", "我还能抢救一下", "求求了，血要没了"],
};
const isRhapsody = () => Modes.is("rhapsody");

Object.assign(UI, {
  // ---------- helpers ----------
  anchor(u, lift = 0) {
    const a = window.Arena3D?.actorOf?.(u);
    if (a) return View.project(a.pos.x, a.pos.y + (a.height || 1.8) * 0.75 + lift / 50, a.pos.z);
    const p = Hex.point(u.x, u.y);
    return { x: p.x, y: p.y - 46 - lift, s: p.s };
  },
  pan(x) { return (x - 800) / 900; },
  walkToPointer(e) {
    const p = this.toVirtual(e), w = View.ground(p.x, p.y), m = View.toLegacy(w.x, w.z);
    Game.moveMascot(m.x, m.y);
  },
  bumpGold(n) {
    const el = $("#goldText");
    if (this.goldShown !== undefined && n > this.goldShown && this.goldOf === G) {
      el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump");
      if (n - this.goldShown >= 5) AudioFX.play("coin");
    }
    this.goldShown = n; this.goldOf = G;
    el.textContent = n;
  },
  banner(text, small = "", cls = "") {
    const b = $("#battleBanner");
    b.className = "battle-banner " + cls;
    b.innerHTML = `${esc(text)}${small ? `<small>${esc(small)}</small>` : ""}`;
    void b.offsetWidth;
    b.classList.add("show");
  },
  splash(title, sub, color) {
    const el = $("#roundSplash");
    el.hidden = true; void el.offsetWidth;
    el.style.setProperty("--c", color || "#ffa93a");
    el.innerHTML = `<strong>${esc(title)}</strong><span>${esc(sub || "")}</span>`;
    el.hidden = false;
    clearTimeout(this.splashT);
    this.splashT = setTimeout(() => (el.hidden = true), 2600);
  },
  starUp(u) { window.Arena3D?.fresh?.add(u); },
  levelUp(n) {
    const a = window.Arena3D, l = a?.legend?.("me");
    if (l) { l.dance(1.8); a.fx.pillar(l.pos, 0x7ae0ff, 1, 5, 0.8); }
    if (n > 2) this.toast(`升到 ${n} 级 · 上阵人数 +1`);
  },

  // ---------- world sync ----------
  syncArena() {
    const A = window.Arena3D;
    if (!A?.ready3d) return;
    const pref = Profile.data.arena, stage = stageOf(G.round);
    A.setTheme(pref === "auto" ? STAGE_THEMES[Math.min(5, stage)] : pref);
    A.setCarousel(G.phase === "carousel");
    A.stage.danger = !this.home && G.phase !== "over" && G.hp / (G.maxHp || 100) <= 0.25 ? 0.5 : 0;
    const ley = {};
    if (isRhapsody() && G.phase !== "carousel") for (const [k, id] of Object.entries(G.ley || {})) ley[k] = LEYS[id];
    A.setLey(ley);
    document.querySelectorAll(".hex.player").forEach((d) => {
      const key = JSON.parse(d.dataset.drop).key, l = ley[key];
      if (l) this.tip(d, () => `<div class="tip-title"><div style="color:${l.color}">${l.name}<small>开战时站在此格的英雄生效 · 每阶段换位</small></div></div><p>${l.desc}</p>`);
      else if (d.tipBound) d.tipContent = () => "";
    });
    this.syncLegends();
    A.preload?.(G.shop.filter(Boolean));
  },
  syncLegends() {
    const A = window.Arena3D;
    if (!A?.ready3d) return;
    if (this.home) return;
    const mine = (isRhapsody() && G.tactician) || Profile.data.legend, ids = A.legendIds;
    const foeOf = (b) => b.tactician || ids[(b.id * 3 + 1) % ids.length];
    for (let i = 0; i < 8; i++) A.setLegend("home" + i, null);
    if (G.phase === "carousel") {
      A.setLegend("foe", null);
      A.setLegend("me", mine, 0, 7.4, Math.PI);
      G.bots.forEach((b) => { const a = -Math.PI / 2 + ((b.id + 1) / 8) * 6.283 + Math.PI; if (b.hp > 0) A.setLegend("bot" + b.id, foeOf(b), Math.cos(a + 0) * 8.6, 0.4 + Math.sin(a) * 6.4, Math.atan2(-Math.cos(a), -Math.sin(a))); });
      return;
    }
    for (const b of G.bots) A.setLegend("bot" + b.id, null);
    const m = View.legacy(G.mascot?.x ?? 202, G.mascot?.y ?? 497);
    A.setLegend("me", mine, m.x, m.z, 2.3);
    const foe = roundType(G.round) === "pvp" && G.bots.find((b) => b.id === G.opponent);
    if (foe && G.phase !== "over") A.setLegend("foe", foeOf(foe), 9.1, -5.4, -0.7); else A.setLegend("foe", null);
  },
  renderMascot() {
    const node = $("#mascot"), m = G.mascot || { x: 202, y: 497 }, w = View.legacy(m.x, m.y), A = window.Arena3D;
    if (!node.firstChild) node.innerHTML = `<img src="${OFFICIAL.mascots[0]}" alt="小小英雄"><span class="legend-tag"></span>`;
    if (A?.ready3d) { if (G.phase !== "carousel") A.legend("me")?.set(w.x, w.z); return; }
    const p = View.project(w.x, 0, w.z);
    node.style.left = p.x - 40 + "px"; node.style.top = p.y - 80 + "px";
  },
  tick(dt) {
    const A = window.Arena3D;
    this.time = (this.time || 0) + dt;
    if (!G || this.home) return;
    // Name plates follow the legends.
    const tag = (node, l, html, cls) => {
      let t = node.querySelector(".legend-tag");
      if (!t) node.append((t = make("span", "legend-tag")));
      if (node.html !== html) { node.html = html; t.className = "legend-tag " + cls; t.innerHTML = html; }
      if (l) { const p = View.project(l.pos.x, 0, l.pos.z); node.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; }
    };
    if (A?.ready3d) {
      const me = A.legend("me"), foe = A.legend("foe"), bot = G.bots.find((b) => b.id === G.opponent), show = G.phase !== "carousel" && G.phase !== "over";
      $("#mascot").hidden = !show; $("#foeMascot").hidden = !show || !foe || !bot;
      if (me && show) tag($("#mascot"), me, `你 <i>♥ ${G.hp}</i>`, "");
      if (foe && bot && show) tag($("#foeMascot"), foe, `${esc(bot.name)} <i>♥ ${bot.hp}</i>`, "foe");
    }
    // Fetch loot automatically if the player leaves it lying around.
    if (G.loot && G.phase === "prep" && !G.paused && !G.choice && !this.blocking) { this.lootIdle = (this.lootIdle || 0) + dt; if (this.lootIdle > 2.2 && !G.mascot?.target) Game.moveMascot(LOOT_SPOT.x, LOOT_SPOT.y); } else this.lootIdle = 0;
    if (G.phase === "prep" && !G.paused) { const s = Math.ceil(G.prepLeft); if (s <= 5 && s > 0 && s !== this.tickAt && !G.choice) AudioFX.play("tick", { rate: 1 + (5 - s) * 0.05 }); this.tickAt = s; }
  },
  syncMusic() {
    if (this.home) return AudioFX.music("home", 0.3);
    const stage = stageOf(G.round), low = G.hp / (G.maxHp || 100) < 0.35;
    if (G.phase === "carousel") AudioFX.music("carousel", 0.4);
    else if (G.phase === "over") AudioFX.music("home", 0.4);
    else if (G.phase === "prep") AudioFX.music("prep", Math.min(1, 0.2 + stage * 0.12));
    else AudioFX.music(roundType(G.round) === "pve" && stage > 1 ? "boss" : "combat", Math.min(1, 0.15 + stage * 0.14 + (low ? 0.25 : 0)));
  },

  // ---------- side panels ----------
  renderPlayers() {
    const old = this.shownHp || {}, now = (this.shownHp = {}), ids = Object.keys(TACTICIANS);
    const list = [{ name: "你", id: -1, hp: G.hp, level: G.level, streak: G.streak, tactician: (isRhapsody() && G.tactician) || Profile.data.legend }, ...G.bots].sort((a, b) => b.hp - a.hp);
    $("#aliveCount").textContent = list.filter((p) => p.hp > 0).length + " / 8";
    $("#players").replaceChildren(...list.map((p, i) => {
      const t = TACTICIANS[p.tactician || ids[(p.id * 3 + 1) % ids.length]];
      now[p.id] = p.hp;
      const d = make("button", "player-row" + (p.id === -1 ? " me" : "") + (p.id === G.opponent ? " target" : "") + (p.hp <= 0 ? " eliminated" : "") + (old[p.id] > p.hp && this.hpOf === G ? " hurt" : ""),
        `<span class="player-position">${i + 1}</span><span class="avatar" style="--who:${t.color}">${t.glyph}</span><div class="player-details"><div class="player-name">${esc(p.name)}${Math.abs(p.streak || 0) >= 2 ? `<span class="player-streak ${p.streak > 0 ? "win" : "lose"}">${p.streak > 0 ? "🔥" : "❄"}${Math.abs(p.streak)}</span>` : ""}</div><div class="player-sub">${p.level} 级${p.id === G.opponent ? " · 本回合对手" : p.id === -1 ? "" : ` · ${t.name}`}</div></div><b class="player-hp">${p.hp}</b><i class="health-line" style="width:${Math.min(100, (p.hp / (G.maxHp || 100)) * 100)}%"></i>`);
      d.onclick = () => { this.scout = this.scout === p.id ? null : p.id; AudioFX.play("click"); this.renderScout(); };
      return d;
    }));
    this.hpOf = G;
    this.renderScout();
  },
  renderQuest() {
    const el = $("#questPanel"), q = isRhapsody() && G.quest;
    el.hidden = !q;
    if (!q) return;
    const def = QUESTS[q.id], v = Math.min(q.goal, q.value || 0);
    el.classList.toggle("done", q.done);
    el.innerHTML = `<b><span>📜 悬赏 · ${def.name}</span><span>${q.done ? "完成" : `${v} / ${q.goal}`}</span></b><p>${def.scale ? `单场战斗一名英雄造成 ${q.goal} 伤害` : def.desc}</p><div class="bar"><i style="width:${q.done ? 100 : (v / q.goal) * 100}%"></i></div><small>奖励：${Rhapsody.rewardText(def.reward)}</small>`;
  },

  // ---------- battle orders ----------
  renderOrder() {
    const btn = $("#btnCommand"), T = isRhapsody() && TACTICIANS[G.tactician];
    btn.hidden = !T || G.phase === "carousel" || G.phase === "over";
    if (btn.hidden) return;
    const live = G.phase === "combat" && Game.engine && !Game.engine.done, left = live ? Game.engine.orders?.[0]?.charges ?? 0 : 1;
    const state = this.aiming ? "aiming" : live ? (left > 0 ? "ready" : "used") : "";
    const key = [G.tactician, state, left, G.phase, stageOf(G.round)].join();
    if (btn.key === key) return;
    btn.key = key;
    btn.className = state;
    btn.style.setProperty("--who", T.color);
    btn.innerHTML = `<span class="orb">${T.glyph}<small>R</small></span><b>${T.order.name}</b><em>${state === "aiming" ? "点击棋盘选择目标" : state === "ready" ? "可以释放！" : state === "used" ? "本场已使用" : "战斗中可用"}</em>`;
    this.tip(btn, () => `<div class="tip-title"><div>${T.glyph} ${T.name} · ${T.title}<small>弈士号令 · 每场战斗 1 次</small></div></div><p style="color:#ffe0a0">${T.order.name}</p><p>${tacticianText(T.order.desc, stageOf(G.round))}</p><p style="color:#ffe0a0">天赋 · ${T.gift.name}</p><p>${T.gift.desc}</p><div class="tip-note">战斗中按 R 释放；第 16 秒仍未使用会自动释放。</div>`);
  },
  fireOrder() {
    const E = Game.engine, o = E?.orders?.[0];
    if (this.aiming) return this.stopAiming();
    if (G.phase !== "combat" || !o || E.done) return isRhapsody() && this.toast("号令要在战斗中释放");
    if (o.charges <= 0) return this.toast("本场号令已经用过了");
    const T = TACTICIANS[o.id];
    if (T.order.target === "none") { Orders.cast(E, 0, null); this.renderOrder(); return; }
    this.aiming = T;
    AudioFX.play("click");
    $("#app").classList.add("aiming-order");
    this.aimMove ??= (e) => this.aimAt(e);
    document.addEventListener("pointermove", this.aimMove);
    window.Arena3D?.setTargeting?.(T.color, []);
    this.renderOrder();
  },
  aimCell(e) {
    const p = this.toVirtual(e), w = View.ground(p.x, p.y);
    return Hex.cells().map((c) => { const q = View.world(c.x, c.y); return { ...c, d: Math.hypot(q.x - w.x, q.z - w.z) }; }).sort((a, b) => a.d - b.d)[0];
  },
  aimAt(e) {
    if (!this.aiming) return;
    const c = this.aimCell(e), r = { ember: 1, nova: 3, sprout: 0, shade: 0 }[Game.engine?.orders?.[0]?.id] ?? 0;
    window.Arena3D?.setTargeting?.(this.aiming.color, c.d > 2 ? [] : Hex.cells().filter((q) => Hex.distance(q, c) <= r).map(Hex.key));
  },
  releaseOrder(e) {
    const c = this.aimCell(e);
    this.stopAiming();
    if (c.d < 2.2 && Game.engine) Orders.cast(Game.engine, 0, { x: c.x, y: c.y });
    this.renderOrder();
  },
  stopAiming() {
    if (!this.aiming) return;
    this.aiming = null;
    $("#app").classList.remove("aiming-order");
    document.removeEventListener("pointermove", this.aimMove);
    window.Arena3D?.setTargeting?.(null, null);
    this.renderOrder();
  },

  // ---------- battle ----------
  beginCombat(engine) {
    this.cancelDrag();
    $("#app").classList.add("combat-active");
    document.body.dataset.phase = "combat";
    $("#unitLayer").innerHTML = "";
    this.combatEls.clear();
    this.kills = {};
    SkillFX.reset();
    window.Arena3D?.reset?.();
    this.renderLoot(); this.renderBench(); this.renderShop(); this.renderItems(); this.syncSelection(); this.syncArena();
    for (const u of engine.units) this.addCombatUnit(u);
    const pve = roundType(G.round) === "pve", foe = G.bots.find((b) => b.id === G.opponent);
    this.banner(pve && stepOf(G.round) === 7 ? "首领来袭" : "战斗开始", pve ? "击败野怪，夺取战利品" : `对阵 ${foe?.name || ""}`);
    if (pve && stepOf(G.round) === 7) { AudioFX.play("c_dragon"); window.Arena3D?.stage?.shake(8, 0.8); }
    this.syncMusic();
  },
  battleEnded(engine) {
    this.stopAiming();
    const w = engine.result.winner, win = w === 0, pvp = roundType(G.round) === "pvp";
    this.banner(win ? "胜 利" : w === 1 ? "落 败" : "平 局", win ? (pvp ? `对手失去 ${Game.playerDamage(engine.result)} 点生命` : "战利品已掉落") : `你失去 ${Game.playerDamage(engine.result)} 点生命`, win ? "win" : "lose");
    AudioFX.play(win ? "win" : "lose", { delay: 0.15 });
    if (w >= 0 && (pvp || !win)) window.Arena3D?.finale?.(w, 0);
  },
  botReact(bot, win) {
    if (!bot || Math.random() > 0.75) return;
    const text = rand(bot.hp > 0 && bot.hp < 30 && win ? BOT_LINES.low : win ? BOT_LINES.lose : BOT_LINES.win);
    this.say(`${bot.name}：${text}`);
  },
  say(text) {
    const d = make("div", "speech", esc(text));
    d.style.left = "1250px"; d.style.top = "196px"; d.style.zIndex = 25;
    $("#app").append(d);
    AudioFX.play("pop");
    setTimeout(() => d.remove(), 3000);
  },
  consumeEvent(e) {
    const A = window.Arena3D, u = e.unit;
    if (!A?.ready3d && e.type === "skill" && u) {
      try { SKILL_RECIPES[e.hero]?.(SkillFX, e, u, heroColor(e.hero)); } catch (error) { console.warn("skill fx", e.hero, error); }
    }
    if (e.type === "spawn") this.addCombatUnit(u);
    if (A?.ready3d) A.event(e);
    if (e.type === "command") {
      const T = TACTICIANS[e.id];
      this.banner(T.order.name, `${e.side ? G.bots.find((b) => b.id === G.opponent)?.name || "对手" : "你"} · ${T.name}发动号令`, (e.side ? "lose" : "win") + " order");
      AudioFX.play({ bubble: "c_water", ember: "c_fire", frost: "c_ice", shade: "c_shadow", pebble: "c_quake", sprout: "c_nature", gear: "c_thunder", nova: "c_void" }[e.id]);
      if (e.id === "ember") AudioFX.play("explode", { delay: 0.9 });
      this.renderOrder();
      return;
    }
    if (!u) return;
    const p = this.anchor(u), pan = this.pan(p.x);
    switch (e.type) {
      case "cast":
        if (!A?.ready3d) (this.combatEls.get(u.fid).combatCache ??= {}).castUntil = performance.now() + 550;
        AudioFX.play("c_" + (AudioFX.ELEMENT?.[u.heroId] || "arcane"), { pan, vol: u.side ? 0.7 : 1 });
        if ((u.star || 1) > 1 || HEROES[u.heroId]?.cost >= 3) SkillFX.text(p.x, p.y - 58, e.name, heroColor(u.heroId), 13, { life: 1.1, rise: 14, weight: 800 });
        break;
      case "skill": if (e.stage === "impact") AudioFX.play("explode", { pan, vol: 0.7 }); break;
      case "attack": {
        const s = u.heroId ? HERO_STYLE[u.heroId]?.[1] || (e.ranged ? "orb" : "slash") : e.ranged ? "orb" : "";
        AudioFX.play(HEAVY.has(u.heroId) || !s ? "blunt" : ATTACK_SOUND[u.range > 1 && s === "slash" ? "orb" : s], { pan, vol: 0.55, rate: 0.9 + ((u.fid * 37) % 25) / 100 });
        if (!A?.ready3d) (this.combatEls.get(u.fid).combatCache ??= {}).attackUntil = performance.now() + 220;
        break;
      }
      case "damage":
        if (e.amount >= 12) {
          const big = e.amount > 400 + stageOf(G.round) * 120, col = e.crit ? "#ffd84a" : e.kind === "magic" ? "#7fd2ff" : e.kind === "true" ? "#ffffff" : "#ffb894";
          SkillFX.text(p.x + (Math.random() - 0.5) * 44, p.y - 12 - Math.random() * 14, Math.round(e.amount) + (e.crit ? "!" : ""), col, e.crit ? 21 : big ? 20 : 14, { pop: e.crit || big, life: big || e.crit ? 1 : 0.75, weight: e.crit || big ? 900 : 700 });
          AudioFX.play(e.crit ? "crit" : "hit", { pan, vol: e.crit ? 0.7 : 0.5 });
        }
        break;
      case "heal": if (e.amount >= 14) { SkillFX.text(p.x + (Math.random() - 0.5) * 30, p.y - 12, "+" + Math.round(e.amount), "#8affa0", 14); if (e.amount > 90) AudioFX.play("heal", { pan }); } break;
      case "text": SkillFX.text(p.x, p.y - 26, e.text, "#ffe9b0", 15, { pop: true }); break;
      case "shield": AudioFX.play("shield", { pan, vol: 0.7 }); break;
      case "dash": AudioFX.play("dash", { pan }); break;
      case "death": AudioFX.play("death", { pan }); this.countKill(e.source); break;
    }
  },
  countKill(src) {
    if (!src?.heroId) return;
    const n = (this.kills[src.fid] = (this.kills[src.fid] || 0) + 1);
    if (n < 3) return;
    const el = $("#streakBanner");
    el.textContent = `${HEROES[src.heroId].name} · ${["三杀", "四杀", "五杀", "六杀", "超神"][Math.min(4, n - 3)]}`;
    el.style.color = src.side ? "#ff9a88" : "#ffd35a";
    el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
    AudioFX.play("streak", { rate: 1 + n * 0.05 });
  },

  // ---------- loot ----------
  renderLoot() {
    const area = $("#lootArea"), w = View.legacy(LOOT_SPOT.x, LOOT_SPOT.y), p = View.project(w.x, 0, w.z), l = G.loot, on = l && G.phase !== "carousel" && G.phase !== "over";
    window.Arena3D?.syncLoot?.(on ? l : null);
    area.style.transform = `translate(${p.x}px,${p.y}px)`;
    const label = l?.fortuneBags ? `福星收菜 ×${l.fortuneBags} · ${l.gold} 金币` : l?.pirateChests ? `豪侠宝箱 ×${l.pirateChests}` : `战利品 · 点击拾取`;
    if (area.key === (on ? label : "")) return;
    area.key = on ? label : "";
    area.innerHTML = on ? `<button class="loot-orb" id="collectOrb" aria-label="前往拾取战利品">✦</button><span class="loot-label">${label}</span>` : "";
    if (on) { AudioFX.play("orb"); $("#collectOrb").onclick = () => Game.moveMascot(LOOT_SPOT.x, LOOT_SPOT.y); }
  },

  // ---------- carousel ----------
  renderCarousel() {
    const panel = $("#carousel"), on = G.phase === "carousel";
    panel.hidden = !on;
    if (!on) { if (panel.firstChild) panel.replaceChildren(); this.carouselKey = ""; return; }
    const key = G.carousel.map((c) => c.heroId + c.item + c.taken).join();
    if (this.carouselKey === key && this.carouselOf === G) return;
    this.carouselKey = key; this.carouselOf = G;
    panel.innerHTML = `<div class="carousel-heading"><h1>共享选秀</h1><p>${G.round === 0 ? "从一位英雄开始，组建属于你的阵容" : "血量较低的弈士优先选取"}</p></div><div class="carousel-footer">点击英雄带走 · 头顶的装备会一同获得</div>`;
    const n = G.carousel.length;
    G.carousel.forEach((c, i) => {
      if (c.taken) return;
      const h = HEROES[c.heroId], d = make("button", "carousel-card", `<img class="carousel-portrait" src="${h.portrait}" alt="${h.name}"><img class="carousel-item" src="${ITEMS[c.item].icon}" alt="${ITEMS[c.item].name}"><strong>${h.name}</strong><small>${ITEMS[c.item].name}</small>`);
      const a = (i / n) * 6.283, p = View.project(Math.cos(a) * 5.6, 0, Math.sin(a) * 4.2 + 0.3);
      d.style.setProperty("--cost", COST_COLORS[h.cost]);
      d.style.left = p.x + "px"; d.style.top = p.y + "px";
      d.onclick = () => { if (G.choice) return; Game.chooseCarousel(i); };
      this.tip(d, () => this.heroTip(h, 1, [c.item]));
      d.seat = { kind: "carousel", i, n };
      panel.append(d);
      window.Arena3D?.attach(d, { heroId: c.heroId, star: 1, items: [] }, 0);
    });
  },

  // ---------- choices: portals, augments, encounters, forges, anomalies ----------
  choiceOpened() { this.peek = false; AudioFX.play(G.choice?.kind === "portal" ? "portal" : "augment"); },
  renderModeChoice() {
    const panel = $("#modeChoice"), c = G.choice;
    const visible = c && !this.home && (["prep", "combat"].includes(G.phase) || (c.kind === "portal" && G.phase === "carousel"));
    // During a battle the choice waits; the flagship clock is paused anyway.
    panel.hidden = !visible || (G.phase === "combat" && isRhapsody());
    if (panel.hidden) { panel.key = ""; return; }
    const key = JSON.stringify([c, G.gold > 10, G.round]);
    if (panel.key === key) return;
    const animate = panel.kind !== c.kind + c.options.join?.() || !panel.key;
    panel.key = key; panel.kind = c.kind + c.options.join?.();
    const glyph = (o) => `<span class="glyph">${o.icon ? `<img src="${o.icon}" alt="">` : `<i style="font-style:normal">${o.glyph || "⬢"}</i>`}</span>`;
    const card = (o, i, cls, style = "") => `<button class="choice-card ${cls} ${o.can === false ? "sold" : ""}" data-pick="${i}" style="--i:${i};${animate ? "" : "animation:none;"}${style}">${glyph(o)}<em>${o.tag || ""}</em><b>${o.name}</b><span>${esc(o.desc)}</span></button>`;
    let title = "", sub = "", cards = [], foot = "", pick = () => {};
    const AUG_GLYPH = (a) => a.icon ? { icon: a.icon } : { glyph: a.now && !a.combat ? "💠" : a.foe ? "❄️" : a.onWin || a.onLose || a.onRoll ? "🎁" : "⚡" };
    if (c.kind === "portal") {
      title = "选择命运之门"; sub = "门后的规则将在整局对所有弈士生效";
      cards = c.options.map((id, i) => card({ ...PORTALS[id], tag: "命运之门" }, i, "fate", `color:${PORTALS[id].color};border-color:${PORTALS[id].color}`));
      pick = (i) => Rhapsody.pickPortal(i);
    } else if (c.kind === "augment") {
      title = `${AUGMENT_TIERS[c.tier]}海克斯强化`; sub = "三选一，效果持续整局";
      cards = c.options.map((id, i) => card({ ...AUGMENTS[id], ...AUG_GLYPH(AUGMENTS[id]), tag: AUGMENT_TIERS[c.tier] }, i, "t" + c.tier));
      foot = `<button id="choiceReroll" ${c.rerolls > 0 ? "" : "disabled"}>↻ 重随（剩余 ${c.rerolls}）</button>`;
      pick = (i) => Modes.pickAugment(i);
    } else if (c.kind === "forge") {
      title = c.title; sub = "挑选一件成装，收入装备区";
      cards = c.options.map((id, i) => card({ name: ITEMS[id].name, icon: ITEMS[id].icon, desc: `${ITEMS[id].basic} ${ITEMS[id].desc}`.slice(0, 92), tag: "神器" }, i, "t2"));
      pick = (i) => Rhapsody.pickForge(i);
    } else if (c.kind === "event") {
      const ev = ENCOUNTERS[c.event];
      title = `奇遇 · ${ev.name}`; sub = ev.intro;
      cards = c.options.map((o, i) => card({ ...o, tag: "" }, i, "fate", `color:${ev.color};border-color:${ev.color}`));
      pick = (i) => Rhapsody.pickEvent(i);
    } else {
      const picked = c.pick !== null && c.pick !== undefined;
      title = picked ? `为「${ANOMALIES[c.options[c.pick]].name}」选择英雄` : "英雄异变"; sub = picked ? "点击下方英雄注入异变，也可以改选其他异变" : "选一种异变，永久注入一名英雄";
      cards = c.options.map((id, i) => card({ ...ANOMALIES[id], glyph: "🧬", tag: "异变" }, i, "t3" + (c.pick === i ? " picked" : "")));
      if (picked) foot = `<div class="choice-targets">${Modes.anomalyTargets().map((r) => `<button data-target="${r.unit.uid}"><img src="${HEROES[r.unit.heroId].portrait}" alt=""><span>${HEROES[r.unit.heroId].name} ${"★".repeat(r.unit.star)}</span></button>`).join("") || "<span>没有可注入的英雄</span>"}</div>`;
      pick = (i) => Modes.chooseAnomaly(i);
    }
    panel.style.setProperty("--n", cards.length);
    panel.classList.toggle("peek", !!this.peek);
    panel.innerHTML = `<button class="choice-peek">${this.peek ? "返回选择" : "查看棋盘"}</button><div class="choice-title"><h2>${title}</h2><p>${sub}</p></div><div class="choice-cards">${cards.join("")}</div><div class="choice-foot">${foot}${isRhapsody() ? "<span>选择期间计时暂停</span>" : "<span>备战结束前未选择将自动选取</span>"}</div>`;
    panel.querySelector(".choice-peek").onclick = () => { this.peek = !this.peek; panel.key = "x"; this.renderModeChoice(); };
    this.choicePick = (i) => { if (c.options[i] !== undefined && c.options[i].can !== false) pick(i); };
    panel.querySelectorAll("[data-pick]").forEach((b) => { b.onclick = () => this.choicePick(Number(b.dataset.pick)); b.onmouseenter = () => AudioFX.play("hover"); });
    panel.querySelectorAll("[data-target]").forEach((b) => (b.onclick = () => Modes.applyAnomaly(c.pick, Number(b.dataset.target))));
    if ($("#choiceReroll")) $("#choiceReroll").onclick = () => { AudioFX.play("refresh"); Modes.rerollAugments(); };
  },
  choiceKey(k) {
    if (!G.choice || $("#modeChoice").hidden || this.peek || !/^[1-4]$/.test(k)) return false;
    this.choicePick?.(Number(k) - 1);
    return true;
  },
  stageOpened(stage) {
    const ley = Object.keys(G.ley || {}).length;
    this.splash(`第 ${stage} 阶段`, `${STAGE_TITLES[Math.min(6, stage)]}${ley ? ` · ${ley} 处地脉亮起` : ""} · 新的悬赏已张贴`, window.Arena3D?.THEMES ? "#ffa93a" : "");
    AudioFX.play("round");
  },
  newMatch() {
    this.shownHp = {}; this.scout = null; this.traitTiers = {}; this.peek = false;
    G.mascot = { x: 202, y: 497 };
    if (G.choice) this.choiceOpened();
    if (this.home) this.closeHome();
  },

  // ---------- results ----------
  renderEnd() {
    const panel = $("#endScreen");
    panel.hidden = G.phase !== "over" || this.home;
    if (panel.hidden) { panel.key = null; return; }
    if (panel.key === G) return;
    panel.key = G;
    $("#toastWrap").replaceChildren();
    const s = G.stats || {}, r = G.result, rank = Profile.rank(), team = Object.values(G.board).sort((a, b) => b.star - a.star || HEROES[b.heroId].cost - HEROES[a.heroId].cost);
    panel.innerHTML = `<div class="end-content"><div class="rank-number">#${G.rank}</div><h1>${G.rank === 1 ? "大吉大利，今晚吃鸡" : G.rank <= 4 ? "漂亮，拿下前四" : "下一局，再战"}</h1><p>抵达 ${roundName(G.round)}${isRhapsody() && G.portal ? ` · ${PORTALS[G.portal].name} · ${TACTICIANS[G.tactician].name}` : ""}</p>
      <div class="end-team">${team.map((u) => `<div style="--cost:${COST_COLORS[HEROES[u.heroId].cost]}"><img src="${HEROES[u.heroId].portrait}" alt=""><i>${"★".repeat(u.star)}</i>${HEROES[u.heroId].name}</div>`).join("")}</div>
      <div class="end-stats"><div><b>${s.wins || 0} / ${s.losses || 0}</b>对弈胜 / 负</div><div><b>${s.kills || 0}</b>击败敌人</div><div><b>${s.best || 0}</b>单场最高伤害${s.bestHero ? ` · ${HEROES[s.bestHero]?.name || ""}` : ""}</div><div><b>${s.rolls || 0}</b>刷新次数</div><div><b>${s.star3 || 0}</b>三星英雄</div></div>
      ${r ? `<div class="end-lp"><span class="rank-badge" style="--rank:${rank.color}">${rank.short}</span><span>${rank.name} · ${rank.lp} 胜点</span><b style="color:${r.delta >= 0 ? "#8affa0" : "#ff9a88"}">${r.delta >= 0 ? "+" : ""}${r.delta}</b>${r.promoted ? '<span class="badge">段位晋升！</span>' : ""}</div>` : ""}
      ${r?.fresh?.length ? `<div class="end-badges">${r.fresh.map((k) => `<span class="badge">🏆 ${ACHIEVEMENTS[k].name}</span>`).join("")}</div>` : ""}
      <div class="end-buttons"><button class="primary" id="again">再来一局</button><button class="ghost-button" id="endHome">返回主菜单</button></div></div>`;
    $("#again").onclick = () => Game.newGame();
    $("#endHome").onclick = () => this.openHome();
    if (G.rank <= 4) window.Arena3D?.celebrate?.();
  },

  // ---------- home ----------
  openHome() {
    const q = new URLSearchParams(location.search);
    if (q.has("demo") || (q.has("play") && !this.homeSeen)) { this.homeSeen = true; if (q.has("play")) { G.paused = false; this.renderPanels(); } return; }
    this.homeSeen = true;
    this.home = true;
    this.stopAiming();
    if (G.phase !== "combat") Game.save();
    G.paused = true;
    document.body.dataset.home = "1";
    window.Arena3D?.setMenu?.(true);
    this.renderHome();
    this.renderEnd();
    this.renderModeChoice();
    this.syncMusic();
  },
  closeHome() {
    this.home = false;
    delete document.body.dataset.home;
    $("#home").hidden = true;
    window.Arena3D?.setMenu?.(false);
    for (let i = 0; i < 8; i++) window.Arena3D?.setLegend?.("home" + i, null);
    G.paused = false;
    this.render();
  },
  renderHome() {
    const home = $("#home"), d = Profile.data, r = Profile.rank(), going = G.phase !== "over" && (G.round > 0 || G.portal), mode = GameVersions.names[GameVersions.current], A = window.Arena3D;
    home.hidden = false;
    const T = TACTICIANS[d.legend];
    home.innerHTML = `<div class="home-title"><h1>金铲铲</h1><p>${mode.split("").join(" ")}</p></div>
      <nav class="home-menu"><button class="go" id="homeGo"><span>${going ? "继续对局" : "开始对局"}</span><small>${going ? `${roundName(G.round)} · ♥ ${G.hp}` : "八人对决"}</small></button>
      ${going ? '<button id="homeNew"><span>开始新对局</span><small>放弃当前进度</small></button>' : ""}
      <button id="homeMode"><span>选择玩法</span><small>${mode} · 共 8 种</small></button>
      <div class="home-row"><button id="homeHeroes"><span>英雄图鉴</span></button><button id="homeArchive"><span>成就</span><small>${d.got.length} / ${Object.keys(ACHIEVEMENTS).length}</small></button></div>
      <div class="home-row"><button id="homeGuide"><span>玩法指南</span></button><button id="homeSettings"><span>设置</span></button></div></nav>
      <button class="home-rank" id="homeRank" style="--rank:${r.color}"><span class="rank-badge">${r.short}</span><span style="text-align:left"><strong>${r.name}${r.top ? ` · ${r.lp}` : ""}</strong><div class="bar"><i style="width:${r.top ? 100 : r.lp}%"></i></div><small>${r.lp}${r.top ? "" : " / 100"} 胜点 · ${d.games} 场 · 前四 ${d.games ? Math.round((d.top4 / d.games) * 100) : 0}%</small></span></button>
      <div class="home-theme">${[["auto", "随阶段变换"], ...Object.entries(A?.THEMES || {}).map(([k, v]) => [k, v.name])].map(([k, n]) => `<button data-theme="${k}" class="${d.arena === k ? "on" : ""}">${n}</button>`).join("")}</div>
      <div class="home-legends"><h3>选择你的弈士${going && isRhapsody() ? "（下一局生效）" : ""}</h3><div class="legend-grid">${Object.entries(TACTICIANS).map(([id, t]) => `<button class="legend-pick ${id === d.legend ? "on" : ""}" data-legend="${id}" style="--who:${t.color}"><i>${t.glyph}</i>${t.name}</button>`).join("")}</div>
      <div class="legend-info"><b>${T.glyph} ${T.name} · ${T.title}</b><br><b>号令 ${T.order.name}</b>：${tacticianText(T.order.desc, 1).replace(/\d+ 魔法伤害/, "随阶段成长的魔法伤害")}<br><b>天赋 ${T.gift.name}</b>：${T.gift.desc}</div></div>`;
    $("#homeGo").onclick = () => { AudioFX.play("pick"); going ? this.closeHome() : Game.newGame(); };
    if (going) $("#homeNew").onclick = () => { AudioFX.play("pick"); Game.newGame(); };
    $("#homeMode").onclick = () => this.versions();
    $("#homeHeroes").onclick = () => this.catalog();
    $("#homeArchive").onclick = $("#homeRank").onclick = () => this.archive();
    $("#homeGuide").onclick = () => this.guide();
    $("#homeSettings").onclick = () => this.settingsDialog();
    home.querySelectorAll("button").forEach((b) => b.addEventListener("mouseenter", () => AudioFX.play("hover")));
    home.querySelectorAll("[data-theme]").forEach((b) => (b.onclick = () => { Profile.set("arena", b.dataset.theme); AudioFX.play("click"); this.syncArena(); this.renderHome(); }));
    home.querySelectorAll("[data-legend]").forEach((b) => (b.onclick = () => {
      Profile.set("legend", b.dataset.legend);
      // Before the first pick of a match the tactician may still be swapped.
      if (isRhapsody() && G.round === 0 && !G.portal) { G.tactician = b.dataset.legend; Game.save(); }
      AudioFX.play("place"); this.renderHome(); A?.legend?.("home0")?.dance(2.5);
    }));
    if (A?.ready3d) {
      A.setLegend("me", null); A.setLegend("foe", null);
      for (const b of G.bots) A.setLegend("bot" + b.id, null);
      const ids = [d.legend, ...Object.keys(TACTICIANS).filter((i) => i !== d.legend)];
      ids.forEach((id, i) => { const a = (i - 4) * 0.42; const l = i ? A.setLegend("home" + i, id, 3.6 + Math.sin(a) * 6.4, 2.6 - Math.cos(a) * 3.2, 0.1 - a * 0.3) : A.setLegend("home0", id, 3.6, 5.2, -0.1); if (!i) l.group.scale.setScalar(1.45); else l.group.scale.setScalar(1); });
      A.stage.danger = 0;
    }
  },
  archive() {
    const d = Profile.data, r = Profile.rank();
    this.dialog("弈士档案", `<div class="end-stats"><div><b>${r.name}</b>${r.lp} 胜点</div><div><b>${d.games}</b>对局</div><div><b>${d.wins}</b>第一名</div><div><b>${d.top4}</b>前四</div><div><b>${d.best}</b>最高单场伤害</div></div><p class="recipe-description">段位越高，电脑弈士的经济、阵容和决策越强。</p><div class="archive">${Object.entries(ACHIEVEMENTS).map(([k, a]) => `<div class="${d.got.includes(k) ? "got" : ""}"><b>${d.got.includes(k) ? "🏆" : "🔒"} ${a.name}</b>${a.desc}</div>`).join("")}</div>`);
  },
  settingsDialog() {
    const s = AudioFX.settings || {}, row = (k, n) => `<label>${n}<input type="range" min="0" max="100" value="${Math.round((s[k] ?? 0.5) * 100)}" data-vol="${k}"><output>${Math.round((s[k] ?? 0.5) * 100)}</output></label>`;
    const seg = (name, key, list, cur) => `<label>${name}<span class="seg" data-seg="${key}">${list.map(([k, n]) => `<button data-v="${k}" class="${String(cur) === k ? "on" : ""}">${n}</button>`).join("")}</span></label>`;
    this.dialog("声音与画面", `<div class="settings">${row("master", "总音量")}${row("music", "音乐")}${row("sfx", "音效")}${seg("静音", "mute", [["false", "开启声音"], ["true", "静音"]], !!G.muted)}${seg("画质", "quality", [["auto", "自动"], ["high", "高"], ["medium", "中"], ["low", "低"]], Profile.data.quality)}<label>模型缓存<span class="seg"><button id="cacheModels">下载全部英雄模型（约 106 MB）</button></span></label></div>`, () => {
      document.querySelectorAll("[data-vol]").forEach((i) => (i.oninput = () => { AudioFX.set?.(i.dataset.vol, i.value / 100); i.nextElementSibling.textContent = i.value; if (i.dataset.vol !== "music") AudioFX.play("coin"); }));
      document.querySelectorAll("[data-seg] button").forEach((b) => (b.onclick = () => {
        const key = b.parentNode.dataset.seg;
        b.parentNode.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
        if (key === "mute") { if (String(!!G.muted) !== b.dataset.v) Game.toggleMute(); } else { Profile.set("quality", b.dataset.v); window.Arena3D?.setQuality?.(b.dataset.v); }
      }));
      $("#cacheModels").onclick = async (e) => {
        const b = e.target, store = window.Arena3D?.modelStore;
        if (!store) return;
        b.disabled = true;
        try { const r = await store.downloadAll((done, total) => (b.textContent = `下载中 ${done} / ${total}`)); b.textContent = r.failed ? "部分失败，点击重试" : "全部模型已缓存"; b.disabled = !r.failed; } catch { b.textContent = "下载失败，点击重试"; b.disabled = false; }
      };
    });
  },
  versions() {
    const cur = GameVersions.current, card = (id, cls, k, n, tag, desc, f) => `<button class="version-card ${cls}" data-version="${id}"><span class="version-kicker">${k}</span><strong>${n}</strong><em class="mode-tagline">${tag}</em><p>${desc}</p><span class="version-features">${f}</span><b>${cur === id ? "当前玩法" : `进入${n} →`}</b></button>`;
    const info = (id) => { const m = MODE_INFO[id]; return card(id, `mode-card ${id}-card`, m.kicker, m.name, m.tagline, m.desc, m.features); };
    this.dialog("选择玩法", `<div class="version-grid six">${info("rhapsody")}${card("rift", "rift-card", "CLASSIC · 经典", "时空裂痕", "原汁原味的八人对局", "不加任何额外规则，纯粹比拼运营与阵容。", "经典羁绊 · 豪侠宝箱")}${card("fortune", "fortune-card", "FORTUNE · 福星", "福星临门", "连败攒福，一波收菜", "集齐福星与天选，等一次逆转，赢下战斗大收菜。", "3 / 6 福星 · 二星天选")}${["hextech", "hyper", "galaxy", "anomaly"].map(info).join("")}<a class="version-card mode-card aram-card" href="aram.html"><span class="version-kicker">ARAM · 嚎哭深渊</span><strong>海克斯大乱斗</strong><em class="mode-tagline">亲自上场的单线乱斗</em><p>右键走位、QWER 放技能，操控 58 位英雄之一在冰桥上与人机对战。</p><b>进入海克斯大乱斗 →</b></a></div><p class="version-note">每种玩法各有一份独立存档，切换时自动保存。</p>`, () => {
      document.querySelectorAll("[data-version]").forEach((b) => (b.onclick = () => {
        AudioFX.play("pick");
        if (b.dataset.version === GameVersions.current) return this.closeDialog();
        const home = this.home;
        Game.switchVersion(b.dataset.version);
        if (home) { G.paused = true; this.renderHome(); }
      }));
    });
  },
});
document.addEventListener("click", (e) => { if (e.target.closest?.("button:not(.shop-card):not(.hex):not(.choice-card):not(.carousel-card):not(#btnRefresh):not(#btnXp):not(#btnFight)")) AudioFX.play("click"); }, true);
document.addEventListener("mouseover", (e) => { const c = e.target.closest?.(".shop-card,.carousel-card"); if (c && c !== UI.hovered) AudioFX.play("hover"); UI.hovered = c; });
window.addEventListener("DOMContentLoaded", () => window.Arena3D?.setQuality?.(Profile.data.quality));
