// 海克斯大乱斗 · 界面与输入。
import { Sim, MAP, rankOf, xpNeed } from "./sim.mjs";
import { Renderer, preloadHeroes } from "./render.mjs";
import { KITS, CLASSES, TEMPLATE_DESC, AUG_BY_ID, AUG_TIERS, AUG_LEVELS, ITEMS, ITEM_BY_ID, statText } from "./data.mjs";

const H = OFFICIAL.heroes;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const KEYS = ["Q", "W", "E", "R"];
const STEP = 1 / 60;
const ICON = {
  sword: "M14.5 3 21 3v6.5L10 20.5 7.5 18 5 20.5 3.5 19 6 16.5 3.5 14z", orb: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4a5 5 0 1 1 0 10 5 5 0 0 1 0-10z",
  heart: "M12 21 3.5 12.3a5.2 5.2 0 0 1 7.4-7.3L12 6.1l1.1-1.1a5.2 5.2 0 0 1 7.4 7.3z", boot: "M7 3h5v9l7 3v4H5V9z",
  bow: "M4 20 20 4M9 4c6 2 9 5 11 11M4 9c2 6 5 9 11 11", hourglass: "M6 3h12v3l-4.5 6L18 18v3H6v-3l4.5-6L6 6z", drop: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z",
  shield: "M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", bolt: "M13 2 5 13h5l-1 9 8-12h-5z", coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 4h2v2h2v2h-4v1h4v4h-2v2h-2v-2H9v-2h4v-1H9V9h2z",
  eye: "M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zm10-3.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z", leaf: "M4 20c0-9 5-15 16-16-1 11-7 16-16 16zm3-3 8-8",
  flame: "M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 1-5 1-9z", giant: "M12 2 15 7h4l-2 5 3 9H4l3-9-2-5h4z", fist: "M6 9h3V6h3v3h1V5h3v4h1V7h3v8a6 6 0 0 1-6 6h-4a4 4 0 0 1-4-4z",
  snow: "M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M12 6l-2-2m2 2 2-2M12 18l-2 2m2-2 2 2", skull: "M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3 6v4h10v-4c1.5-1 3-3 3-6a8 8 0 0 0-8-8zM9 10.5a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zm6 0a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z",
  thorn: "M12 2l2 6 6-2-4 5 6 3-7 1 1 7-4-5-4 5 1-7-7-1 6-3-4-5 6 2z", wing: "M3 18C5 9 10 4 21 3c-1 4-3 6-6 7 2 0 3 0 4 1-2 3-5 4-8 4 1 1 2 1 3 1-3 2-7 3-11 2z", gem: "M6 3h12l4 6-10 12L2 9zM2 9h20M9 3 7 9l5 12 5-12-2-6",
};
const STROKED = new Set(["bow", "snow", "leaf", "gem"]);
const TPL_ICON = { line: "bow", pierce: "bow", cone: "wing", aoe: "flame", nova: "snow", spin: "hourglass", dash: "boot", blink: "bolt", target: "eye", execute: "skull", buff: "fist", empower: "sword", shield: "shield", heal: "heart", storm: "flame", global: "bow", hook: "thorn", steroid: "giant", requiem: "skull" };
const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name] || ICON.orb}" ${STROKED.has(name) ? 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' : 'fill="currentColor"'}/></svg>`;

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("jcc-aram-" + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("jcc-aram-" + k, JSON.stringify(v)); } catch { /* 无痕模式下忽略 */ } },
};
const ui = { hero: store.get("hero", "Ashe"), size: store.get("size", 5), difficulty: store.get("difficulty", 1), filter: "all", paused: false, aug: false, shop: false, shopTab: "rec", mouse: { x: innerWidth / 2, y: innerHeight / 2 }, held: new Set() };
if (!KITS[ui.hero]) ui.hero = "Ashe";
let sim = null, renderer = null, last = 0, acc = 0, raf = 0, firstBlood = false;

// ---------- hero select ----------
function abilityLine(h, i) {
  const [name, tpl] = KITS[h].kit[i];
  return `<li><kbd>${KEYS[i]}</kbd><b>${esc(name)}</b><span>${TEMPLATE_DESC[tpl]}</span></li>`;
}
function renderSelect() {
  const ids = Object.keys(KITS).filter((id) => H[id] && (ui.filter === "all" || KITS[id].cls === ui.filter));
  $("#heroGrid").innerHTML = ids.map((id) => `<button class="hero-tile${id === ui.hero ? " active" : ""}" data-hero="${id}" title="${esc(H[id].name)} · ${CLASSES[KITS[id].cls].name}"><img src="${H[id].portrait}" alt="" loading="lazy"><span>${esc(H[id].name)}</span></button>`).join("");
  $("#classTabs").innerHTML = [["all", "全部"], ...Object.entries(CLASSES).map(([k, c]) => [k, c.name])].map(([k, n]) => `<button data-cls="${k}" class="${ui.filter === k ? "active" : ""}">${n}</button>`).join("");
  const h = H[ui.hero], kit = KITS[ui.hero];
  $("#heroDetail").innerHTML = `<div class="splash" style="background-image:url('${h.splash}')"><div><em>${CLASSES[kit.cls].name} · ${kit.scale === "ap" ? "法术伤害" : "物理伤害"} · ${h.range >= 3 ? "远程" : h.range === 2 ? "中程" : "近战"}</em><strong>${esc(h.name)}</strong></div></div><ul class="kit">${[0, 1, 2, 3].map((i) => abilityLine(ui.hero, i)).join("")}</ul>`;
  $("#optSize").innerHTML = [3, 4, 5].map((n) => `<button data-size="${n}" class="${ui.size === n ? "active" : ""}">${n} v ${n}</button>`).join("");
  $("#optDiff").innerHTML = ["简单", "普通", "困难"].map((n, i) => `<button data-diff="${i}" class="${ui.difficulty === i ? "active" : ""}">${n}</button>`).join("");
}
function bindSelect() {
  $("#select").addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.hero) ui.hero = t.dataset.hero;
    else if (t.dataset.cls) ui.filter = t.dataset.cls;
    else if (t.dataset.size) ui.size = +t.dataset.size;
    else if (t.dataset.diff) ui.difficulty = +t.dataset.diff;
    else if (t.id === "btnRandom") { const ids = Object.keys(KITS).filter((id) => H[id]); ui.hero = ids[Math.floor(Math.random() * ids.length)]; ui.filter = "all"; }
    else if (t.id === "btnStart") return startMatch();
    else return;
    renderSelect();
  });
}
function buildRoster() {
  const ids = Object.keys(KITS).filter((id) => H[id] && id !== ui.hero).sort(() => Math.random() - 0.5);
  const front = (id) => ["tank", "fighter"].includes(KITS[id].cls), carry = (id) => ["marksman", "mage"].includes(KITS[id].cls);
  const take = (test) => { const i = ids.findIndex(test); return ids.splice(i < 0 ? 0 : i, 1)[0]; };
  const teams = [[ui.hero], []];
  for (const team of [0, 1]) {
    const list = teams[team];
    if (!list.some(front)) list.push(take(front));
    if (!list.some(carry) && list.length < ui.size) list.push(take(carry));
    while (list.length < ui.size) list.push(take(() => true));
    list.length = ui.size;
  }
  return teams.flatMap((list, team) => list.map((heroId, i) => ({ heroId, team, player: team === 0 && i === 0 })));
}
async function startMatch() {
  store.set("hero", ui.hero); store.set("size", ui.size); store.set("difficulty", ui.difficulty);
  const roster = buildRoster();
  $("#select").hidden = true;
  $("#loading").hidden = false;
  $("#loadTeams").innerHTML = [0, 1].map((t) => `<div class="load-team t${t}">${roster.filter((r) => r.team === t).map((r) => `<figure class="${r.player ? "me" : ""}"><img src="${H[r.heroId].splash}" alt=""><figcaption>${esc(H[r.heroId].name)}${r.player ? " · 你" : ""}</figcaption></figure>`).join("")}</div>`).join('<div class="vs">VS</div>');
  await Promise.race([preloadHeroes(roster.map((r) => r.heroId), (d, n) => ($("#loadBar").style.width = (d / n) * 100 + "%")), new Promise((r) => setTimeout(r, 25000))]);
  sim = new Sim({ heroes: H, roster, difficulty: ui.difficulty });
  window.ARAM = { sim, ui };
  $("#loading").hidden = true;
  $("#game").hidden = false;
  if (!renderer) renderer = new Renderer($("#view"), $("#overlay"));
  renderer.resize();
  renderer.setSim(sim);
  window.ARAM.renderer = renderer;
  Object.assign(ui, { paused: false, aug: false, shop: false });
  firstBlood = false;
  for (const id of ["#shop", "#score", "#pause", "#end", "#augPanel"]) $(id).hidden = true;
  $("#feed").innerHTML = "";
  buildHud();
  announce("欢迎来到嚎哭深渊", "摧毁敌方水晶枢纽即可获胜");
  last = performance.now();
  acc = 0;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

// ---------- HUD ----------
function buildHud() {
  const p = sim.player, h = H[p.heroId];
  $("#hudPortrait").innerHTML = `<img src="${h.portrait}" alt=""><b id="hudLevel">3</b>`;
  $("#abilities").innerHTML = p.kit.map(([name, tpl], i) => `<button class="ab" data-slot="${i}" aria-label="${KEYS[i]} ${esc(name)}">${i === 3 ? `<img src="${h.skill.icon}" alt="">` : `<i class="glyph">${svg(TPL_ICON[tpl])}</i>`}<kbd>${KEYS[i]}</kbd><span class="cd"></span><em class="rank"></em></button>`).join("") +
    p.sums.map((s, i) => `<button class="ab sum" data-sum="${i}" aria-label="${s.name}"><i class="glyph">${svg(s.id === "flash" ? "bolt" : "heart")}</i><kbd>${"DF"[i]}</kbd><span class="cd"></span></button>`).join("");
  $("#hudName").textContent = h.name;
}
const cache = new Map();
function set(sel, text) {
  if (cache.get(sel) === text) return;
  cache.set(sel, text);
  const el = $(sel);
  if (el) el.textContent = text;
}
function setHtml(sel, html) {
  if (cache.get(sel) === html) return;
  cache.set(sel, html);
  $(sel).innerHTML = html;
}
const fmtTime = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
function updateHud() {
  const p = sim.player;
  set("#clock", fmtTime(sim.time));
  set("#killsBlue", String(sim.kills[0]));
  set("#killsRed", String(sim.kills[1]));
  setHtml("#structs", [0, 1].map((t) => `<span class="pips t${t}">${sim.structs[t].flat().map((s) => `<i class="${s.type}${s.alive ? "" : " down"}" title="${s.label}"></i>`).join("")}</span>`).join(""));
  set("#hudLevel", String(p.level));
  set("#hpText", `${Math.max(0, Math.ceil(p.hp))} / ${Math.round(p.maxHp)}`);
  const shield = sim.shieldOf(p);
  $("#hpFill").style.width = Math.max(0, (p.hp / Math.max(p.maxHp, p.hp + shield)) * 100) + "%";
  $("#shieldFill").style.width = Math.min(100, ((p.hp + shield) / Math.max(p.maxHp, p.hp + shield)) * 100) + "%";
  $("#xpFill").style.width = (p.level >= 18 ? 100 : (p.xp / xpNeed(p.level)) * 100) + "%";
  set("#gold", String(Math.floor(p.gold)));
  set("#kda", `${p.kills} / ${p.deaths} / ${p.assists}`);
  set("#cs", `补刀 ${p.cs}`);
  setHtml("#stats", [["攻击", Math.round(p.ad)], ["法强", Math.round(p.ap)], ["护甲", Math.round(p.armor)], ["魔抗", Math.round(p.mr)], ["攻速", p.as.toFixed(2)], ["移速", Math.round(p.ms * 100)], ["急速", Math.round(p.haste)], ["暴击", Math.round(p.crit * 100) + "%"]].map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join(""));
  document.querySelectorAll("#abilities .ab").forEach((el) => {
    const slot = el.dataset.slot, cdEl = el.querySelector(".cd");
    let cd, max, off = !p.alive;
    if (slot !== undefined) {
      cd = p.cds[slot]; max = p.cdMax[slot];
      const rank = rankOf(p.level, +slot);
      if (!rank) off = true;
      const rankEl = el.querySelector(".rank"), dots = "●".repeat(rank);
      if (rankEl.textContent !== dots) rankEl.textContent = dots;
    } else { const s = p.sums[el.dataset.sum]; cd = s.cd; max = s.max; }
    const txt = cd > 0 ? (cd < 1 ? cd.toFixed(1) : String(Math.ceil(cd))) : "";
    if (cdEl.textContent !== txt) cdEl.textContent = txt;
    cdEl.style.setProperty("--p", cd > 0 ? Math.min(1, cd / max) : 0);
    el.classList.toggle("off", off);
    el.classList.toggle("ready", !off && cd <= 0);
  });
  setHtml("#inventory", Array.from({ length: 6 }, (_, i) => { const it = ITEM_BY_ID[p.items[i]]; return `<button class="slot" data-inv="${i}" ${it ? `title="${esc(it.name)} · ${statText(it.stats)}"` : "disabled"}>${it ? `<img src="${it.icon}" alt="${esc(it.name)}">` : ""}</button>`; }).join(""));
  setHtml("#augBar", p.augs.map((id) => { const a = AUG_BY_ID[id]; return `<span class="aug-chip tier${a.tier}" data-tip="${esc(a.name)}｜${esc(a.desc)}">${svg(a.icon)}</span>`; }).join("") +
    AUG_LEVELS.slice(p.augs.length + p.augChoices).map((l) => `<span class="aug-chip empty" data-tip="${l} 级解锁下一个海克斯强化">${l}</span>`).join(""));
  const dead = !p.alive && sim.winner === null;
  $("#deathBanner").hidden = !dead;
  if (dead) set("#respawnText", `${Math.max(0, p.respawn - sim.time).toFixed(1)} 秒后复活 · 现在可以按 P 打开商店`);
  $("#game").classList.toggle("is-dead", dead);
  $("#btnShop").classList.toggle("can", sim.canShop(p));
  if (ui.shop) renderShop();
  if (!$("#score").hidden) renderScore();
  drawMinimap();
}
function drawMinimap() {
  const c = $("#minimap"), g = c.getContext("2d"), W = c.width, Hh = c.height;
  const px = (x) => ((x + MAP.half) / (MAP.half * 2)) * W, pz = (z) => ((z + MAP.width + 2) / (MAP.width * 2 + 4)) * Hh;
  g.clearRect(0, 0, W, Hh);
  g.fillStyle = "rgba(60,90,115,.75)";
  g.fillRect(0, pz(-MAP.width), W, pz(MAP.width) - pz(-MAP.width));
  for (const u of sim.units) {
    if (!u.alive) continue;
    g.fillStyle = u.team ? "#ff5d55" : "#4db4ff";
    if (u.kind === "struct") g.fillRect(px(u.x) - 4, pz(u.z) - 4, 8, 8);
    else if (u.kind === "minion") g.fillRect(px(u.x) - 1, pz(u.z) - 1, 2.5, 2.5);
  }
  for (const r of sim.relics) if (r.alive) { g.fillStyle = "#6dffa0"; g.beginPath(); g.arc(px(r.x), pz(r.z), 2.5, 0, 7); g.fill(); }
  for (const h of sim.heroes) {
    if (!h.alive) continue;
    g.beginPath(); g.arc(px(h.x), pz(h.z), h === sim.player ? 5.5 : 4.5, 0, 7);
    g.fillStyle = h === sim.player ? "#7dffb0" : h.team ? "#ff8a7a" : "#8fd0ff"; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = "#04101a"; g.stroke();
  }
  g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 1;
  const half = 17 * renderer.cam.zoom;
  g.strokeRect(px(renderer.cam.x - half), 1, px(renderer.cam.x + half) - px(renderer.cam.x - half), Hh - 2);
}

// ---------- feed & announcements ----------
function announce(title, sub = "", kind = "") {
  const el = $("#announce");
  el.className = kind;
  el.innerHTML = `<strong>${esc(title)}</strong>${sub ? `<span>${esc(sub)}</span>` : ""}`;
  el.hidden = false;
  clearTimeout(announce.t);
  announce.t = setTimeout(() => (el.hidden = true), 2600);
}
function feed(html) {
  const el = document.createElement("div");
  el.innerHTML = html;
  $("#feed").prepend(el);
  while ($("#feed").children.length > 5) $("#feed").lastChild.remove();
  setTimeout(() => el.remove(), 7000);
}
const face = (h) => `<img src="${H[h.heroId].portrait}" alt="" class="t${h.team}">`;
function onEvent(e) {
  const p = sim.player;
  if (e.t === "kill") {
    const k = e.killer;
    feed(`${k ? face(k) : '<i class="exec">☠</i>'}<span>${k ? esc(k.name) : e.src?.kind === "struct" ? "防御塔" : "小兵"}</span><b>击杀</b><span>${esc(e.victim.name)}</span>${face(e.victim)}`);
    if (!firstBlood) { firstBlood = true; announce("第一滴血", k ? `${k.name} 击杀了 ${e.victim.name}` : ""); }
    else if (k === p) announce("你击杀了 " + e.victim.name, "", "good");
    else if (e.victim === p) announce("你被击杀了", k ? `凶手：${k.name}` : "", "bad");
  } else if (e.t === "structure") {
    const mine = e.u.team === p.team;
    announce(`${mine ? "我方" : "敌方"}${e.u.label}被摧毁`, "", mine ? "bad" : "good");
  } else if (e.t === "augment" && e.u !== p) {
    feed(`${face(e.u)}<span>${esc(e.u.name)}</span><b class="tier${e.a.tier}">强化</b><span>${esc(e.a.name)}</span>`);
  } else if (e.t === "end") setTimeout(showEnd, 1600);
}

// ---------- augments ----------
function openAugments() {
  const p = sim.player;
  if (!p.offers) sim.rollOffers(p);
  ui.aug = true;
  renderAugments();
  $("#augPanel").hidden = false;
}
function renderAugments() {
  const p = sim.player;
  $("#augPanel").innerHTML = `<div class="aug-head"><em>HEXTECH AUGMENT</em><h2>选择一个海克斯强化</h2><p>第 ${p.augIndex + 1} / ${AUG_LEVELS.length} 个强化 · 剩余重随 ${p.rerolls} 次 · 选择期间对局暂停</p></div><div class="aug-cards">${p.offers.map((id, i) => { const a = AUG_BY_ID[id]; return `<article class="aug-card tier${a.tier}" style="--i:${i}"><button class="pick" data-pick="${i}"><span class="tier">${AUG_TIERS[a.tier]}</span><i class="hex">${svg(a.icon)}</i><strong>${esc(a.name)}</strong><p>${esc(a.desc)}</p><b>点击选择 · 按 ${i + 1}</b></button><button class="reroll" data-reroll="${i}" ${p.rerolls ? "" : "disabled"}>⟳ 重随</button></article>`; }).join("")}</div>`;
}
function pickAugment(i) {
  const p = sim.player, a = AUG_BY_ID[p.offers?.[i]];
  if (!a || !sim.pickAugment(p, i)) return;
  $("#augPanel").hidden = true;
  ui.aug = false;
  announce(`获得强化：${a.name}`, a.desc, "tier" + a.tier);
  last = performance.now();
}

// ---------- shop ----------
function renderShop() {
  const p = sim.player, can = sim.canShop(p), tag = p.cls === "tank" ? "tank" : p.scale;
  const list = ITEMS.filter((it) => ui.shopTab === "all" || (ui.shopTab === "rec" ? it.tags.includes(tag) : it.tags.includes(ui.shopTab)));
  setHtml("#shopBody", `<header><h2>商店</h2><span class="gold-pill">◉ ${Math.floor(p.gold / 10) * 10}</span><nav>${[["rec", "推荐"], ["ad", "攻击"], ["ap", "法术"], ["tank", "防御"], ["all", "全部"]].map(([k, n]) => `<button data-tab="${k}" class="${ui.shopTab === k ? "active" : ""}">${n}</button>`).join("")}</nav><button id="closeShop" aria-label="关闭商店">×</button></header>
    <p class="shop-note ${can ? "ok" : ""}">${can ? (p.items.length >= 6 ? "装备栏已满，点击下方装备可以 60% 价格出售。" : "点击装备购买；点击已有装备以 60% 价格出售。") : "只有在泉水或阵亡时才能购买装备。"}</p>
    <div class="shop-grid">${list.map((it) => `<button class="item${p.items.includes(it.id) ? " owned" : ""}" data-buy="${it.id}" ${can && p.gold >= it.cost && p.items.length < 6 ? "" : "disabled"}><img src="${it.icon}" alt=""><div><b>${esc(it.name)}</b><span>${statText(it.stats)}</span></div><em>◉ ${it.cost}</em></button>`).join("")}</div>
    <footer>${Array.from({ length: 6 }, (_, i) => { const it = ITEM_BY_ID[p.items[i]]; return `<button class="slot" data-sell="${i}" ${it && can ? `title="出售 ${esc(it.name)}（+${Math.round(it.cost * 0.6)}）"` : "disabled"}>${it ? `<img src="${it.icon}" alt="${esc(it.name)}">` : ""}</button>`; }).join("")}</footer>`);
}
function toggleShop(open = !ui.shop) {
  ui.shop = open;
  $("#shop").hidden = !open;
  if (open) { cache.delete("#shopBody"); renderShop(); }
}

// ---------- scoreboard & end ----------
function teamRows(team) {
  return sim.heroes.filter((h) => h.team === team).map((h) => `<tr class="${h === sim.player ? "me" : ""}${h.alive ? "" : " dead"}"><td>${face(h)}<b>${h.level}</b></td><td>${esc(h.name)}${h === sim.player ? "（你）" : ""}</td><td>${h.kills} / ${h.deaths} / ${h.assists}</td><td>${Math.round(h.dmgDealt).toLocaleString()}</td><td class="items">${h.items.map((id) => `<img src="${ITEM_BY_ID[id].icon}" alt="" title="${esc(ITEM_BY_ID[id].name)}">`).join("")}</td><td class="augs">${h.augs.map((id) => `<span class="aug-chip tier${AUG_BY_ID[id].tier}" title="${esc(AUG_BY_ID[id].name)}：${esc(AUG_BY_ID[id].desc)}">${svg(AUG_BY_ID[id].icon)}</span>`).join("")}</td></tr>`).join("");
}
const tableHtml = () => [0, 1].map((t) => `<table class="t${t}"><thead><tr><th colspan="2">${t === sim.player.team ? "我方" : "敌方"} · ${sim.kills[t]} 击杀</th><th>K / D / A</th><th>对英雄伤害</th><th>装备</th><th>海克斯</th></tr></thead><tbody>${teamRows(t)}</tbody></table>`).join("");
function renderScore() {
  setHtml("#score", `<h2>计分板 <span>${fmtTime(sim.time)}</span></h2>${tableHtml()}`);
}
function showEnd() {
  const win = sim.winner === sim.player.team;
  $("#end").innerHTML = `<div class="end-card ${win ? "win" : "lose"}"><em>${win ? "VICTORY" : "DEFEAT"}</em><h1>${win ? "胜利" : "失败"}</h1><p>对局时长 ${fmtTime(sim.time)} · ${sim.kills[0]} : ${sim.kills[1]}</p>${tableHtml()}<div class="end-actions"><button id="btnAgain" class="primary">再来一局</button><button id="btnReselect">更换英雄</button><a href="index.html">返回金铲铲</a></div></div>`;
  $("#end").hidden = false;
}
function backToSelect() {
  cancelAnimationFrame(raf);
  $("#game").hidden = true;
  $("#select").hidden = false;
  renderSelect();
}

// ---------- tooltips ----------
function tipFor(el) {
  const p = sim?.player;
  if (el.dataset.tip) { const [t, d] = el.dataset.tip.split("｜"); return `<b>${t}</b>${d ? `<p>${d}</p>` : ""}`; }
  if (!p) return "";
  if (el.dataset.slot !== undefined) {
    const i = +el.dataset.slot, [name, tpl, o] = p.kit[i], rank = rankOf(p.level, i);
    const dmgTpl = !["buff", "steroid", "shield", "heal"].includes(tpl) && !(tpl === "blink" && !o.m && !o.emp);
    const cc = o.cc?.stun ? `眩晕 ${o.cc.stun} 秒` : o.cc?.slow ? `减速 ${Math.round(o.cc.slow[0] * 100)}%` : "";
    return `<b>${esc(name)}</b><i>${KEYS[i]} · ${rank ? `等级 ${rank}` : i === 3 ? "6 级解锁" : "尚未学习"} · 冷却 ${sim.cdOf(p, i).toFixed(1)} 秒</i><p>${TEMPLATE_DESC[tpl]}。</p>${dmgTpl ? `<p>伤害约 <u>${Math.round(sim.abilityDamage(p, i, o.m ?? o.emp ?? 1))}</u>（${o.type === "true" ? "真实" : p.scale === "ap" ? "魔法" : "物理"}）${cc ? " · " + cc : ""}</p>` : cc ? `<p>${cc}</p>` : ""}`;
  }
  if (el.dataset.sum !== undefined) return el.dataset.sum === "0" ? "<b>闪现</b><i>D</i><p>朝鼠标方向瞬移一小段距离。</p>" : "<b>治疗术</b><i>F</i><p>为自己和附近生命最低的友军回复生命，并短暂加速。</p>";
  return "";
}
function reachOf(p, i) {
  const [, tpl, o] = p.kit[i], R = p.abilityRange;
  if (["nova", "spin"].includes(tpl) || o.follow) return (o.radius || 3.5) * R;
  if (["buff", "steroid", "empower", "heal", "requiem", "global"].includes(tpl)) return tpl === "heal" && !o.self ? 7 : 0;
  if (tpl === "shield") return o.allies && o.allies < 20 ? o.allies : 0;
  return Math.min(40, (o.range || { cone: 5.5, aoe: 8, dash: 5.5, blink: 4.5, target: 6, execute: 6, storm: 8 }[tpl] || 10) * R);
}
function bindTooltips() {
  const tip = $("#tip");
  document.addEventListener("pointermove", (e) => {
    ui.mouse.x = e.clientX; ui.mouse.y = e.clientY;
    const el = e.target.closest?.("[data-slot],[data-sum],[data-tip]");
    const html = el && !$("#game").hidden ? tipFor(el) : "";
    tip.hidden = !html;
    if (html) {
      if (tip.dataset.h !== html) { tip.innerHTML = html; tip.dataset.h = html; }
      const r = tip.getBoundingClientRect();
      tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX - r.width / 2)) + "px";
      tip.style.top = Math.max(8, e.clientY - r.height - 18) + "px";
    }
    if (renderer && sim) renderer.showRange(el?.dataset.slot !== undefined ? reachOf(sim.player, +el.dataset.slot) : ui.held.has("c") ? sim.player.range + 0.6 : 0);
  });
}

// ---------- input ----------
function aimPoint() {
  return renderer.ground(ui.mouse.x, ui.mouse.y) || { x: sim.player.x, z: sim.player.z };
}
function nearestEnemyPoint() {
  const p = sim.player;
  const foe = sim.enemiesOf(p.team, p.x, p.z, 14).sort((a, b) => (b.kind === "hero") - (a.kind === "hero") || Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  return foe ? { x: foe.x, z: foe.z } : { x: p.x + Math.sin(p.face) * 5, z: p.z + Math.cos(p.face) * 5 };
}
function castSlot(i, aim = aimPoint()) {
  const p = sim.player;
  if (blocked() || !p.alive) return;
  if (!sim.cast(p, i, aim) && p.cds[i] <= 0 && rankOf(p.level, i) > 0 && !sim.has(p, "stun")) flashHint("范围内没有可选目标");
  else p.order = p.order?.type === "move" ? p.order : null;
}
function flashHint(text) {
  const el = $("#hint");
  el.textContent = text;
  el.hidden = false;
  clearTimeout(flashHint.t);
  flashHint.t = setTimeout(() => (el.hidden = true), 1100);
}
const blocked = () => !sim || ui.paused || ui.aug || sim.winner !== null;
function command(clientX, clientY, forceAttack) {
  if (blocked() || !sim.player.alive) return;
  const enemy = renderer.pickEnemy(clientX, clientY), point = renderer.ground(clientX, clientY);
  if (enemy) { sim.cmdAttack(enemy); renderer.markMove(enemy.x, enemy.z, true); }
  else if (point) {
    if (forceAttack) {
      const p = sim.player, foe = sim.enemiesOf(p.team, point.x, point.z, 5, { structs: true }).sort((a, b) => Math.hypot(a.x - point.x, a.z - point.z) - Math.hypot(b.x - point.x, b.z - point.z))[0];
      if (foe) { sim.cmdAttack(foe); renderer.markMove(foe.x, foe.z, true); return; }
    }
    sim.cmdMove(point.x, point.z);
    renderer.markMove(Math.max(-MAP.half, Math.min(MAP.half, point.x)), Math.max(-MAP.width, Math.min(MAP.width, point.z)));
  }
}
function setPaused(v) {
  ui.paused = v;
  $("#pause").hidden = !v;
  last = performance.now();
}
function bindGame() {
  const view = $("#overlay");
  view.addEventListener("contextmenu", (e) => { e.preventDefault(); command(e.clientX, e.clientY, e.shiftKey); });
  view.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || (e.button === 0 && ui.held.has("a"))) { command(e.clientX, e.clientY, ui.held.has("a")); ui.held.delete("a"); }
    else if (e.button === 0 && ui.shop) toggleShop(false);
  });
  view.addEventListener("pointermove", (e) => {
    if (!sim || blocked()) return;
    view.style.cursor = renderer.pickEnemy(e.clientX, e.clientY) ? "crosshair" : "default";
  });
  view.addEventListener("wheel", (e) => { e.preventDefault(); renderer.cam.zoom = Math.max(0.65, Math.min(1.5, renderer.cam.zoom + Math.sign(e.deltaY) * 0.08)); }, { passive: false });
  addEventListener("resize", () => renderer?.resize());
  addEventListener("blur", () => ui.held.clear());
  addEventListener("keyup", (e) => {
    ui.held.delete(e.key.toLowerCase());
    if (e.key === "Tab") $("#score").hidden = true;
  });
  addEventListener("keydown", (e) => {
    if ($("#game").hidden || !sim) return;
    const k = e.key.toLowerCase();
    if (k === "tab") { e.preventDefault(); if ($("#score").hidden) { cache.delete("#score"); renderScore(); $("#score").hidden = false; } return; }
    if (e.repeat && !["arrowleft", "arrowright"].includes(k)) return;
    ui.held.add(k);
    if (ui.aug) { if (["1", "2", "3"].includes(k)) pickAugment(+k - 1); return; }
    if (k === "escape") { if (ui.shop) toggleShop(false); else if (sim.winner === null) setPaused(!ui.paused); return; }
    if (ui.paused || sim.winner !== null) return;
    const slot = "qwer".indexOf(k);
    if (slot >= 0 && k.length === 1) return castSlot(slot);
    if (k === "d" || k === "f") { if (sim.player.alive) sim.summoner(sim.player, k === "d" ? 0 : 1, aimPoint()); return; }
    if (k === "s") return sim.cmdStop();
    if (k === "p" || k === "b") return toggleShop();
    if (k === "y") { renderer.cam.locked = !renderer.cam.locked; flashHint(renderer.cam.locked ? "镜头已锁定" : "镜头已解锁 · 方向键或屏幕边缘移动镜头"); return; }
    if (k === " ") { e.preventDefault(); renderer.cam.x = sim.player.x; }
  });
  $("#abilities").addEventListener("click", (e) => {
    const b = e.target.closest(".ab");
    if (!b || blocked()) return;
    if (b.dataset.slot !== undefined) castSlot(+b.dataset.slot, nearestEnemyPoint());
    else if (sim.player.alive) { const p = sim.player, dir = p.team ? 1 : -1; sim.summoner(p, +b.dataset.sum, b.dataset.sum === "0" ? { x: p.x + dir * 6, z: p.z } : p); }
  });
  $("#btnShop").onclick = () => toggleShop();
  $("#btnPause").onclick = () => setPaused(true);
  $("#btnLock").onclick = () => { renderer.cam.locked = !renderer.cam.locked; $("#btnLock").classList.toggle("on", renderer.cam.locked); };
  $("#btnScore").onclick = () => { const s = $("#score"); if (s.hidden) { cache.delete("#score"); renderScore(); } s.hidden = !s.hidden; };
  $("#shop").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "closeShop") return toggleShop(false);
    if (b.dataset.tab) ui.shopTab = b.dataset.tab;
    else if (b.dataset.buy) sim.buy(sim.player, b.dataset.buy);
    else if (b.dataset.sell) sim.sell(sim.player, +b.dataset.sell);
    renderShop();
  });
  $("#augPanel").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.pick) pickAugment(+b.dataset.pick);
    else if (b.dataset.reroll && sim.rerollAugment(sim.player, +b.dataset.reroll)) renderAugments();
  });
  $("#pause").addEventListener("click", (e) => {
    const id = e.target.closest("button")?.id;
    if (id === "btnResume") setPaused(false);
    else if (id === "btnQuit") { setPaused(false); backToSelect(); }
    else if (id === "btnRestart") { setPaused(false); startMatch(); }
  });
  $("#end").addEventListener("click", (e) => {
    const id = e.target.closest("button")?.id;
    if (id === "btnAgain") startMatch();
    else if (id === "btnReselect") backToSelect();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && sim && sim.winner === null && !$("#game").hidden && !ui.aug) setPaused(true); });
}

// ---------- loop ----------
function frame(t) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
  last = t;
  let simDt = 0;
  if (!ui.paused && !ui.aug && sim.winner === null) {
    acc += dt;
    while (acc >= STEP) { sim.step(STEP); acc -= STEP; simDt += STEP; }
  }
  for (const e of sim.events) onEvent(e);
  const cam = renderer.cam;
  if (!cam.locked && !ui.paused) {
    const edge = ui.mouse.x < 12 ? -1 : ui.mouse.x > innerWidth - 12 ? 1 : 0;
    cam.x += ((ui.held.has("arrowright") ? 1 : 0) - (ui.held.has("arrowleft") ? 1 : 0) + edge) * dt * 34;
    if (ui.held.has(" ")) cam.x = sim.player.x;
  }
  renderer.frame(dt, simDt);
  sim.events.length = 0;
  updateHud();
  if (sim.player.augChoices > 0 && !ui.aug && sim.winner === null) openAugments();
}

bindSelect();
bindGame();
bindTooltips();
renderSelect();
