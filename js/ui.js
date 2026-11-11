"use strict";
const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const make = (tag, cls, html = "") => {
  const d = document.createElement(tag);
  d.className = cls;
  d.innerHTML = html;
  return d;
};
const itemImage = (id) =>
  `<img src="${ITEMS[id].icon}" alt="${esc(ITEMS[id].name)}" draggable="false">`;
const UI = {
  selected: null,
  blocking: false,
  scout: null,
  damageTab: false,
  fx: [],
  combatEls: new Map(),
  unitNodes: new WeakMap(),
  scale: 1,
  drag: null,
  suppressClick: false,
  init() {
    const fit = () => {
      const scale = Math.min(innerWidth / 1600, innerHeight / 900);
      this.scale = scale;
      $("#app").style.transform = `scale(${scale})`;
      $("#app").style.left = (innerWidth - 1600 * scale) / 2 + "px";
      $("#app").style.top = (innerHeight - 900 * scale) / 2 + "px";
    };
    fit();
    window.addEventListener("resize", fit);
    this.ctx = $("#effects").getContext("2d");
    $("#arena").addEventListener("click", (e) => {
      if (this.suppressClick || this.selected || this.blocking || e.target.closest(".unit,#lootArea,button:not(.hex)")) return;
      this.walkToPointer(e);
    });
    $("#arena").addEventListener("contextmenu", (e) => {
      if (e.target.closest(".unit,button:not(.hex)")) return;
      e.preventDefault();
      this.walkToPointer(e);
    });
    for (const p of Hex.cells()) {
      const d = make("button", "hex " + (p.y >= 4 ? "player" : "enemy"));
      const pt = Hex.point(p.x, p.y);
      d.style.left = pt.x + "px";
      d.style.top = pt.y + "px";
      d.style.width = 65 + p.y * 2.1 + "px";
      d.setAttribute("aria-label", `棋盘 ${p.x + 1} 列 ${p.y + 1} 行`);
      if (p.y >= 4) {
        d.dataset.drop = JSON.stringify({ type: "board", key: Hex.key(p) });
        d.onclick = () => this.destination({ type: "board", key: Hex.key(p) });
      }
      $("#hexGrid").append(d);
    }
    for (let i = 0; i < 9; i++) {
      const d = make("div", "bench-slot");
      d.dataset.slot = i + 1;
      d.dataset.drop = JSON.stringify({ type: "bench", idx: i });
      d.onclick = (e) => {
        if (!e.target.closest(".unit"))
          this.destination({ type: "bench", idx: i });
      };
      $("#bench").append(d);
    }
    $("#btnXp").onclick = () => Game.buyXp();
    $("#btnRefresh").onclick = () => Game.rollShop();
    $("#btnFight").onclick = () => Game.startBattle();
    $("#btnAuto").onclick = () => {
      if (G.phase === "prep") {
        Game.autoDeploy();
        Game.save();
      }
    };
    $("#btnLock").onclick = () => Game.toggleLock();
    $("#btnMute").onclick = () => Game.toggleMute();
    $("#btnPause").onclick = () => Game.togglePause();
    $("#btnSpeed").onclick = () => {
      G.speed = G.speed === 1 ? 2 : 1;
      this.renderPanels();
    };
    $("#btnGuide").onclick = () => this.guide();
    $("#btnVersion").onclick = () => this.versions();
    $("#fortunePanel").onclick = () => this.fortuneGuide();
    $("#modePanel").onclick = () => this.dialog(`${GameVersions.names[GameVersions.current]} · 玩法说明`, Modes.guideHtml());
    $("#btnRecipes").onclick = () => this.recipes();
    $("#btnHeroes").onclick = () => this.catalog();
    $("#closeDialog").onclick = () => this.closeDialog();
    $("#dialog").onclick = (e) => {
      if (e.target === $("#dialog")) this.closeDialog();
    };
    $("#btnRestart").onclick = () =>
      this.dialog(
        "重新开局",
        '<p class="recipe-description">开始一场新的八人对局，当前对局进度将被替换。</p><button class="primary" id="confirmRestart">开始新对局</button>',
        () => ($("#confirmRestart").onclick = () => Game.newGame()),
      );
    $("#btnFullscreen").onclick = () => {
      const p = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
      p?.catch(() => this.toast("当前窗口不支持全屏"));
    };
    $("#tabTraits").onclick = () => {
      this.damageTab = false;
      this.renderTraits();
    };
    $("#tabDamage").onclick = () => {
      this.damageTab = true;
      this.renderTraits();
    };
    $(".shop-dock").addEventListener("click", (e) => {
      if (this.suppressClick) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    document.addEventListener("pointermove", (e) => this.pointerMove(e));
    document.addEventListener("pointerup", (e) => this.pointerUp(e));
    document.addEventListener("pointercancel", () => this.cancelDrag());
    window.addEventListener("blur", () => this.cancelDrag());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        this.closeDialog();
        this.selected = null;
        this.cancelDrag();
        this.syncSelection();
        return;
      }
      if (this.blocking) {
        if (e.key === "Tab") {
          const nodes = [
            ...$("#dialog").querySelectorAll("button,input,select,[tabindex]"),
          ].filter((n) => !n.disabled);
          const first = nodes[0],
            last = nodes[nodes.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            last.focus();
            e.preventDefault();
          } else if (!e.shiftKey && document.activeElement === last) {
            first.focus();
            e.preventDefault();
          }
        }
        return;
      }
      if (e.repeat || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === "d") Game.rollShop();
      if (k === "f") Game.buyXp();
      if (k === "e" && this.selected && this.selected.type !== "item")
        Game.sell(this.selected);
      if (k === " ") {
        e.preventDefault();
        Game.startBattle();
      }
    });
  },
  render() {
    if (!G) return;
    this.cancelDrag();
    this.hideTip();
    this.renderPanels();
    this.renderShop();
    this.renderBench();
    this.renderItems();
    if (G.phase !== "combat") this.renderBoard();
    this.renderLoot();
    this.renderMascot();
    this.renderCarousel();
    this.renderModeChoice();
    this.renderEnd();
    this.syncSelection();
  },
  renderPanels() {
    if (!G) return;
    const fortune = GameVersions.current === "fortune";
    document.body.classList.toggle("fortune-mode", fortune);
    document.title = `金铲铲 · ${GameVersions.names[GameVersions.current]}`;
    $(".brand-sub").textContent = GameVersions.names[GameVersions.current];
    $(".edition").textContent = GameVersions.current === "rift" ? "本地练习 · v1.11" : "本地改编 · v1.11";
    $(".arena-caption span").textContent = `· ${GameVersions.names[GameVersions.current]}`;
    $("#dialogEyebrow").textContent = GameVersions.names[GameVersions.current];
    $("#modeFooter").textContent = GameVersions.current === "rift" ? "时空裂痕 · 单机练习" : `${GameVersions.names[GameVersions.current]} · 本地改编`;
    document.body.dataset.mode = GameVersions.current;
    const modePanel = $("#modePanel"), modeHtml = Modes.panelHtml();
    modePanel.hidden = !modeHtml;
    if (modeHtml) modePanel.innerHTML = modeHtml;
    const panel = $("#fortunePanel");
    panel.hidden = !fortune;
    if (fortune) {
      const n = (G.phase === "combat" ? Game.battleTraitCounts : traitCounts(Object.values(G.board)))?.fortune || 0;
      const f = G.fortune, reward = GameVersions.reward(f.losses, n >= 6);
      panel.innerHTML = `<span class="fortune-heading">福星 · ${n >= 6 ? "六福临门" : n >= 3 ? "鸿运当头" : "等待上阵"} <b>${n} / ${n >= 3 ? 6 : 3}</b></span><strong>${f.losses}<small> 败积累</small><em>胜利收菜</em></strong><span>${n >= 3 ? "下次获胜" : "激活后获胜"}：${reward.gold} 金币${reward.components + reward.completed ? ` + ${reward.components + reward.completed} 件装备` : ""}</span><span class="fortune-foot">已收菜 ${f.cashouts} 次 · 点击查看规则</span>`;
    }
    $("#roundLabel").textContent = roundName(G.round);
    $("#phaseLabel").textContent =
      G.phase === "over"
        ? "对局结束"
        : G.phase === "carousel"
          ? "共享选秀"
          : G.phase === "combat"
            ? "战斗环节"
            : "备战环节";
    const count = stageOf(G.round) === 1 ? 4 : 7;
    $("#roundTrack").innerHTML = Array.from(
      { length: count },
      (_, i) =>
        `<span class="round-node ${i + 1 === stepOf(G.round) ? "current" : i + 1 < stepOf(G.round) ? "past" : ""}">${(stageOf(G.round) === 1 && i === 0) || (stageOf(G.round) > 1 && i === 3) ? "◈" : stageOf(G.round) === 1 || i === 6 ? "♟" : "⚔"}</span>`,
    ).join("");
    $("#goldText").textContent = G.gold;
    $("#levelText").textContent = "等级 " + G.level;
    $("#xpText").textContent =
      G.level === 9 ? "MAX" : `${G.xp} / ${XP_REQ[G.level]}`;
    $("#xpFill").style.width =
      G.level === 9 ? "100%" : (G.xp / XP_REQ[G.level]) * 100 + "%";
    $("#interestDots").innerHTML = Array.from(
      { length: Modes.interestCap() },
      (_, i) => `<i class="${G.gold >= (i + 1) * 10 ? "on" : ""}"></i>`,
    ).join("");
    const interest = Modes.interest(G.gold);
    $("#incomeText").textContent = Modes.is("hyper")
      ? `基础 +5   狂暴模式无利息`
      : `基础 +5   利息 +${interest}   连胜/败 ${G.streak ? Math.abs(G.streak) : "—"}${G.bonusIncome ? `   工资 +${G.bonusIncome}` : ""}`;
    $("#rollCost").innerHTML = G.freeRolls > 0 ? `<kbd>D</kbd> 免费 ×${G.freeRolls}` : `<kbd>D</kbd> ◉ ${Modes.rollCost()}`;
    $("#btnXp").firstElementChild.innerHTML = Modes.canBuyXp() ? "购买经验 <kbd>F</kbd>" : "按回合自动升级";
    $("#btnXp").lastElementChild.textContent = Modes.canBuyXp() ? "◉ 4" : "";
    if (!Modes.canBuyXp() && G.level < 9) $("#xpText").textContent = `下次 ${roundName(Math.max(G.round + 1, (Modes.hyperLevel(G.round) - 2) * 3))}`;
    $("#incomeText").title =
      `上回合收入：基础 ${G.income.base}，利息 ${G.income.interest}，连胜/败 ${G.income.streak}，胜利 ${G.income.win}`;
    $("#oddsText").innerHTML = ODDS[G.level]
      .map(
        (p, i) =>
          `<span style="color:${COST_COLORS[i + 1]}" title="${i + 1}费英雄概率">${p}%</span>`,
      )
      .join("");
    $("#btnLock").textContent = G.locked ? "◆ 已锁定" : "◇ 锁定";
    $("#btnLock").classList.toggle("on", G.locked);
    $("#btnMute").textContent = G.muted ? "♩" : "♪";
    $("#btnMute").style.opacity = G.muted ? ".4" : "1";
    $("#btnPause").textContent = G.paused ? "▶" : "Ⅱ";
    $("#btnPause").title = G.paused ? "继续计时" : "暂停";
    $("#btnSpeed").textContent = G.speed + "×";
    for (const id of ["btnXp", "btnRefresh", "btnLock"])
      $("#" + id).disabled = !Game.canManage();
    for (const id of ["btnFight", "btnAuto"])
      $("#" + id).disabled = G.phase !== "prep";
    if (G.level === 9 || !Modes.canBuyXp()) $("#btnXp").disabled = true;
    $("#btnFight").innerHTML =
      G.phase === "combat"
        ? "<span>战斗中</span><small>AUTO BATTLE</small>"
        : G.phase === "carousel"
          ? "<span>选择弈子</span><small>CAROUSEL</small>"
          : "<span>准备就绪</span><small>SPACE</small>";
    $("#population").innerHTML =
      `${Object.keys(G.board).length}<span> / ${Game.capacity()}</span>`;
    $("#benchCount").textContent = G.bench.filter(Boolean).length + " / 9";
    $("#opponentTag").innerHTML =
      G.phase === "carousel"
        ? "◈ 共享选秀 · 选择携带装备的英雄"
        : roundType(G.round) === "pve"
          ? `<i></i>野怪回合 · ${creepWave(G.round)[0] ? CREEPS[creepWave(G.round)[0].creepId].name : ""}`
          : `<i></i>${esc(G.bots.find((b) => b.id === G.opponent)?.name || "等待对手")} <span style="color:#749081">· 对手棋盘</span>`;
    $("#saveStatus").textContent = G.paused ? "对局已暂停" : "对局自动保存";
    this.updateTimer();
    this.renderPlayers();
    this.renderTraits();
    $("#history").innerHTML = G.history
      .map(
        (h) =>
          `<i class="history-dot ${h.win ? "" : "loss"}" title="${h.round} ${h.win ? "胜利" : "失利"}"></i>`,
      )
      .join("");
  },
  updateTimer() {
    if (!G) return;
    const text = G.paused
      ? "Ⅱ"
      : G.phase === "prep"
        ? Math.max(0, Math.ceil(G.prepLeft))
        : G.phase === "combat"
          ? Math.max(0, Math.ceil(60 - (Game.engine?.time || 0)))
          : "∞";
    // Called every frame: only touch the DOM when the visible value changes.
    const urgent = G.phase === "prep" && G.prepLeft < 10;
    if (this.timerText === text && this.timerUrgent === urgent) return;
    this.timerText = text;
    this.timerUrgent = urgent;
    const timer = $("#timer");
    timer.textContent = text;
    timer.classList.toggle("urgent", urgent);
  },
  renderPlayers() {
    const arr = [
      { name: "你", id: -1, hp: G.hp, level: G.level },
      ...G.bots,
    ].sort((a, b) => b.hp - a.hp);
    $("#aliveCount").textContent = arr.filter((p) => p.hp > 0).length + " / 8";
    $("#players").innerHTML = "";
    arr.forEach((p, i) => {
      const d = make(
        "button",
        "player-row" +
          (p.id === -1 ? " me" : "") +
          (p.id === G.opponent ? " target" : "") +
          (p.hp <= 0 ? " eliminated" : ""),
      );
      d.innerHTML = `<span class="player-position">${i + 1}</span><img class="avatar" src="${OFFICIAL.mascots[(p.id + 1) % OFFICIAL.mascots.length]}" alt=""><div class="player-details"><div class="player-name">${esc(p.name)}</div><div class="player-sub">${p.id === -1 ? "你的棋盘" : p.id === G.opponent ? "本回合对手" : "电脑弈士"} · ${p.level}级</div></div><b class="player-hp">${p.hp}</b><i class="health-line" style="width:${Math.min(100, (p.hp / (G.maxHp || 100)) * 100)}%"></i>`;
      d.onclick = () => {
        this.scout = this.scout === p.id ? null : p.id;
        this.renderScout();
      };
      $("#players").append(d);
    });
    this.renderScout();
  },
  renderScout() {
    const panel = $("#scoutPanel");
    if (this.scout === null || this.scout === -1) {
      panel.hidden = true;
      return;
    }
    const bot = G.bots.find((b) => b.id === this.scout);
    if (!bot) return;
    panel.hidden = false;
    panel.innerHTML = `<div class="scout-title">${esc(bot.name)} · 阵容</div><div class="scout-units">${Game.botArmy(
      bot,
    )
      .map(
        (u) =>
          `<img src="${HEROES[u.heroId].portrait}" title="${esc(HEROES[u.heroId].name)} ${"★".repeat(u.star)}" alt="${esc(HEROES[u.heroId].name)}">`,
      )
      .join("")}</div><div class="scout-tip">点击排名中的弈士可查看阵容</div>`;
  },
  renderTraits() {
    const traits = $("#synergyList"),
      damage = $("#damageList");
    traits.hidden = this.damageTab;
    damage.hidden = !this.damageTab;
    $("#tabTraits").classList.toggle("active", !this.damageTab);
    $("#tabDamage").classList.toggle("active", this.damageTab);
    if (this.damageTab) {
      this.renderDamage();
      return;
    }
    traits.innerHTML = "";
    const cnt = traitCounts(Object.values(G.board)),
      entries = Object.entries(cnt).sort(
        (a, b) => !!tierOf(b[0], b[1]) - !!tierOf(a[0], a[1]) || b[1] - a[1],
      );
    if (!entries.length) {
      traits.innerHTML =
        '<div class="empty-traits"><strong>◈</strong>将英雄放入棋盘<br>激活阵容羁绊</div>';
      return;
    }
    for (const [id, n] of entries) {
      const t = TRAITS[id],
        tier = tierOf(id, n),
        next = t.thresholds.find((x) => x > n) || t.thresholds.at(-1);
      const d = make(
        "div",
        "trait-row" + (tier ? " active" : ""),
        `<span class="trait-icon"><img src="${t.icon}" alt=""></span><span class="trait-name">${t.name}</span><span class="trait-count">${n}<span> / ${next}</span></span>`,
      );
      const content = () =>
          `<div class="tip-title"><img src="${t.icon}"><div>${t.name}<small>${n} 名不同英雄 · ${t.thresholds.join(" / ")}</small></div></div><p>${esc(t.desc)}</p>${t.effects.map((text, i) => `<p style="color:${i < tier ? "#e2ce8d" : "#829a8a"}">${esc(text)}</p>`).join("")}${this.traitHeroes(id)}`;
      this.tip(d, content);
      d.tabIndex = 0;
      d.setAttribute("role", "button");
      d.onclick = () => this.dialog(t.name + " · 羁绊英雄", content());
      d.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); d.click(); } };
      traits.append(d);
    }
  },
  traitHeroes(id) {
    const board = new Set(Object.values(G.board).map(u => u.heroId));
    const bench = new Set(G.bench.filter(Boolean).map(u => u.heroId));
    return `<div class="trait-heroes"><h4>同羁绊英雄</h4><div class="trait-hero-grid">${Object.values(HEROES)
      .filter(h => h.traits.includes(id)).sort((a, b) => a.cost - b.cost)
      .map(h => `<div class="trait-hero ${board.has(h.id) ? "deployed" : ""}"><img src="${h.portrait}" alt="${h.name}" style="border-color:${COST_COLORS[h.cost]}"><span>${h.name}</span><small>${h.cost}费 · ${board.has(h.id) ? "已上阵" : bench.has(h.id) ? "备战席" : "未拥有"}</small></div>`).join("")}</div></div>`;
  },
  renderDamage(engine = Game.engine) {
    const data =
      G.phase === "combat" && engine
        ? engine.units
            .filter((u) => u.side === 0 && u.heroId)
            .map((u) => ({ heroId: u.heroId, damage: u.damage }))
            .sort((a, b) => b.damage - a.damage)
        : G.lastDamage || [];
    const max = Math.max(1, ...data.map((u) => u.damage));
    $("#damageList").innerHTML = data.length
      ? data
          .map(
            (u) =>
              `<div class="damage-row"><img src="${HEROES[u.heroId].portrait}"><div class="damage-main">${HEROES[u.heroId].name}<span>${Math.round(u.damage)}</span><div class="damage-bar"><i style="width:${(u.damage / max) * 100}%"></i></div></div></div>`,
          )
          .join("")
      : '<div class="empty-traits"><strong>⚔</strong>战斗后显示伤害统计</div>';
  },
  renderShop() {
    const shop = $("#shop");
    shop.innerHTML = "";
    for (const [i, id] of G.shop.entries()) {
      if (!id) {
        shop.append(
          make(
            "div",
            "shop-empty",
            "<b>◈</b><span>" +
              (G.phase === "carousel" ? "选秀后开启" : "已招募") +
              "</span>",
          ),
        );
        continue;
      }
      const h = HEROES[id], hint = Game.upgradeHint(id), owned = hint.owned;
      const chosen = G.chosenOffer === i, price = h.cost * (chosen ? 3 : 1);
      const d = make("button", "shop-card" + (chosen ? " chosen-card" : "") + (G.gold < price ? " poor" : "") + (hint.star ? " can-upgrade" : owned ? " is-owned" : ""));
      d.style.setProperty("--cost", COST_COLORS[h.cost]);
      d.setAttribute("aria-label", `购买 ${h.name} ${h.cost}金币`);
      d.disabled = !Game.canManage();
      d.innerHTML = `<img class="shop-art" src="${h.splash}" draggable="false" alt="${h.name}"><div class="shop-traits">${h.traits.map((t) => `<span><img src="${TRAITS[t].icon}">${TRAITS[t].name}</span>`).join("")}</div><div class="shop-name">${h.name}</div><div class="shop-cost">◉ ${h.cost}</div>${owned ? `<span class="shop-owned">已拥有 ${owned}</span>` : ""}`;
      d.onclick = () => Game.buy(i);
      d.querySelector('.shop-cost').textContent = `◉ ${price}`;
      if (chosen) d.append(make("span", "upgrade-badge", "福星天选 · ★★"));
      else if (hint.star || hint.shopMerge) d.append(make("span", "upgrade-badge", hint.star ? `买入升 ${hint.star} 星` : "同店凑齐可升星"));
      d.setAttribute("aria-label", `购买 ${h.name} ${price}金币${chosen ? "，福星天选二星" : hint.star ? `，买入升${hint.star}星` : owned ? `，已拥有${owned}张` : ""}`);
      this.tip(d, () => (chosen ? '<p class="chosen-tip">福星天选：直接二星，福星人数 +1。每位弈士只能持有一名。</p>' : '') + this.heroTip(h, chosen ? 2 : 1));
      shop.append(d);
    }
  },
  renderBench() {
    [...$("#bench").children].forEach((s, i) => {
      const u = G.bench[i];
      const d = u ? this.unitEl(u, { type: "bench", idx: i }) : null;
      if (d) { d.style.left = ''; d.style.top = ''; d.style.zIndex = ''; }
      for (const child of [...s.children]) if (child !== d) child.remove();
      if (d && d.parentNode !== s) s.append(d);
    });
  },
  unitEl(u, loc = null, side = 0) {
    const h = u.heroId ? HEROES[u.heroId] : CREEPS[u.creepId];
    const signature = `${u.heroId || u.creepId}:${u.star || 1}:${side}`;
    const cached = this.unitNodes.get(u);
    const reuse = cached?.signature === signature;
    const d = reuse ? cached.node : make(
        "div",
        `unit star${u.star || 1} ${side ? "enemy" : ""} ${u.creepId ? "monster " + u.creepId : ""}`,
      );
    if (!reuse) {
      cached?.node.remove();
      this.unitNodes.set(u, { signature, node: d });
      d.style.setProperty("--cost", COST_COLORS[h.cost || 0]);
      d.dataset.uid = u.uid || u.fid || "";
      d.setAttribute("aria-label", h.name);
    d.innerHTML = `<div class="unit-base"></div>${u.heroId ? `<img class="unit-portrait" src="${h.portrait}" draggable="false" alt="${h.name}">` : this.monsterArt(u.creepId)}<div class="unit-stars">${u.heroId ? "★".repeat(u.star || 1) : ""}</div><div class="unit-bars"><div class="unit-health"></div><div class="unit-mana"></div></div><div class="unit-name">${h.name}</div><div class="unit-equips">${(u.items || []).map(itemImage).join("")}</div>`;
    }
    const equipment = (u.items || []).join(',');
    if (d.dataset.equipment !== equipment) {
      d.querySelector('.unit-equips').innerHTML = (u.items || []).map(itemImage).join('');
      d.dataset.equipment = equipment;
    }
    d.tabIndex = loc ? 0 : -1;
    d.classList.toggle('fortune-chosen', u.chosen === 'fortune');
    d.classList.toggle('anomaly', !!u.anomaly);
    d.classList.toggle('anomaly-titanic', u.anomaly === 'titanic');
    d.dataset.anomaly = u.anomaly && typeof ANOMALIES !== 'undefined' ? ANOMALIES[u.anomaly]?.name || '' : '';
    d.querySelector('.unit-name').textContent = h.name + (u.chosen ? ' · 天选' : '') + (u.clone ? ' · 分身' : '');
    const pair = !!loc && u.star < 3 && Game.refs().filter((r) => r.unit.heroId === u.heroId && r.unit.star === u.star).length >= 2;
    d.classList.toggle('has-pair', pair);
    if (pair && !d.querySelector('.unit-pair')) d.append(make('span', 'unit-pair', '对子'));
    if (!pair) d.querySelector('.unit-pair')?.remove();
    if (loc) {
      d.dataset.drop = JSON.stringify(loc);
      d.dataset.loc = JSON.stringify(loc);
      d.onpointerdown = (e) => this.pointerDown(e, loc, d);
      d.onclick = (e) => {
        e.stopPropagation();
        if (this.suppressClick) return;
        if (!Game.canEdit(loc)) return;
        if (this.selected) {
          if (
            this.selected.type === "item" ||
            JSON.stringify(this.selected) !== JSON.stringify(loc)
          ) {
            this.destination(loc);
            return;
          }
        }
        this.selected =
          JSON.stringify(this.selected) === JSON.stringify(loc) ? null : loc;
        this.syncSelection();
      };
      d.onkeydown = (e) => {
        if (e.key === "Enter") {
          this.selected = loc;
          this.syncSelection();
        }
      };
      d.oncontextmenu = (e) => {
        e.preventDefault();
        this.heroDetail(u.heroId, u.star, u);
      };
      this.tip(d, () => this.equipPreviewTip(this.selected, loc) || this.heroTip(h, u.star, u.items, u));
    } else if (u.heroId) this.tip(d, () => this.heroTip(h, u.star, u.items, u));
    window.Characters3D?.attach(d, u, side);
    return d;
  },
  monsterArt(id) {
    if (id === "wolf")
      return '<img class="monster-image" src="assets/heroes/wolf.png" alt="暗影狼">';
    if (["krug", "golem", "herald"].includes(id))
      return '<img class="monster-image" src="assets/heroes/golem.png" alt="魔像">';
    if (id === "dragon")
      return '<img class="monster-image" src="assets/heroes/binglong.png" alt="亚龙">';
    return `<span class="monster-symbol" style="--monster:${CREEPS[id].color}">${id === "caster" ? "♝" : id === "raptor" ? "♞" : id === "spider" ? "✣" : "♟"}</span>`;
  },
  renderBoard() {
    const layer = $("#unitLayer");
    const keep = new Set();
    this.fx = [];
    SkillFX.reset();
    this.ctx.clearRect(0, 0, 1250, 740);
    $("#app").classList.remove("combat-active");
    for (const [key, u] of Object.entries(G.board)) {
      const [x, y] = key.split(",").map(Number),
        p = Hex.point(x, y),
        d = this.unitEl(u, { type: "board", key });
      d.style.left = p.x + "px";
      d.style.top = p.y + "px";
      d.style.zIndex = 5 + y;
      keep.add(d);
      if (d.parentNode !== layer) layer.append(d);
    }
    if (G.phase === "prep") {
      const specs = Game.preview();
      const signature = JSON.stringify([G.round, G.opponent, specs]);
      if (this.previewSignature !== signature) {
        this.previewSignature = signature;
        this.previewEngine = new CombatEngine([], specs, { visual: false });
      }
      const preview = this.previewEngine;
      for (const u of preview.units) {
        const p = Hex.point(u.x, u.y),
          d = this.unitEl(u, null, 1);
        d.classList.add("preview");
        d.style.left = p.x + "px";
        d.style.top = p.y + "px";
        d.style.zIndex = 5 + u.y;
        keep.add(d);
        if (d.parentNode !== layer) layer.append(d);
      }
    }
    for (const child of [...layer.children]) if (!keep.has(child)) child.remove();
    this.renderMascot();
    this.renderLoot();
  },
  walkToPointer(e) {
    const rect = $("#arena").getBoundingClientRect();
    Game.moveMascot((e.clientX - rect.left) / this.scale, (e.clientY - rect.top) / this.scale);
  },
  renderMascot() {
    const node = $("#mascot"), m = G.mascot || { x: 202, y: 497 };
    if (!node.firstChild) node.innerHTML = `<img src="${OFFICIAL.mascots[0]}" alt="小小英雄"><span class="mascot-name"></span>`;
    // Runs every frame while idle; skip identical style writes.
    const key = `${G.hp}|${Math.round(m.x)}|${Math.round(m.y)}|${!!m.target}`;
    if (node.renderKey === key && node.firstChild) return;
    node.renderKey = key;
    node.querySelector(".mascot-name").textContent = `你 · ${G.hp}`;
    node.style.left = m.x - 34 + "px";
    node.style.top = m.y - 68 + "px";
    node.classList.toggle("walking", !!m.target);
  },
  renderLoot() {
    $("#lootArea").innerHTML = G.loot
      ? G.loot.fortuneBags
        ? `<button class="loot-orb fortune-orb" id="collectOrb" aria-label="领取福星福袋">福</button><span class="loot-label">福星收菜 ×${G.loot.fortuneBags} · ${G.loot.gold} 金币 · 点击领取</span>`
        : G.loot.pirateChests
        ? `<button class="loot-orb" id="collectOrb" aria-label="走过去开启豪侠宝箱">▣</button><span class="loot-label">豪侠宝箱 ×${G.loot.pirateChests} · 点击前往开启</span>`
        : '<button class="loot-orb" id="collectOrb" aria-label="走过去拾取金币和装备">✦</button><span class="loot-label">点击前往 · 靠近拾取金币和装备</span>'
      : "";
    if (G.loot) $("#collectOrb").onclick = () => Game.moveMascot(871, 449);
  },
  renderItems() {
    const bar = $("#itemBar");
    bar.innerHTML = "";
    G.items.forEach((id, i) => {
      const d = make("button", "item-slot", itemImage(id));
      d.setAttribute("aria-label", ITEMS[id].name);
      d.dataset.drop = JSON.stringify({ type: "inventory", idx: i });
      d.dataset.loc = JSON.stringify({ type: "item", idx: i });
      d.onpointerdown = (e) => this.pointerDown(e, { type: "item", idx: i }, d);
      d.onclick = () => {
        if (this.suppressClick || !Game.canManage()) return;
        if (this.selected?.type === "item" && this.selected.idx !== i) {
          Game.craft(this.selected.idx, i);
          return;
        }
        this.selected =
          this.selected?.type === "item" && this.selected.idx === i
            ? null
            : { type: "item", idx: i };
        this.syncSelection();
      };
      this.tip(d, () => this.equipPreviewTip(this.selected, { type: "inventory", idx: i }) || this.itemTip(id));
      bar.append(d);
    });
    for (let i = G.items.length; i < 8; i++)
      bar.append(
        make("div", "item-slot empty", i === G.items.length ? "+" : ""),
      );
    bar.append(make("div", "equipment-hint", "拖动悬停预览 · 松手合成 · Esc 取消"));
    $("#rewardsInfo").textContent = G.rewards.length
      ? `奖励暂存 ${G.rewards.length} 位英雄 · 腾出备战席后领取`
      : "";
  },
  destination(dst) {
    if (this.suppressClick || !this.selected) return;
    if (dst.type === "sell") {
      if (this.selected.type !== "item") Game.sell(this.selected);
    } else if (dst.type === "inventory" && this.selected.type === "item")
      Game.craft(this.selected.idx, dst.idx);
    else Game.move(this.selected, dst);
  },
  syncSelection() {
    const selecting = !!this.selected;
    $("#app").classList.toggle("selecting", selecting);
    document
      .querySelectorAll("[data-loc]")
      .forEach((d) =>
        d.classList.toggle(
          "selected",
          JSON.stringify(this.selected) === d.dataset.loc,
        ),
      );
    $("#interactionHint").textContent =
      this.selected?.type === "item"
        ? "选择英雄装备，或选择另一个小件合成"
        : selecting
          ? "点击目标格移动 · E 或拖到招募栏出售 · Esc 取消"
          : G.phase === "combat" ? "战斗中可买牌、D 刷新、F 升级 · 升星下场生效" : "点击空地移动小精灵 · 靠近法球拾取 · 拖动英雄上阵";
  },
  pointerDown(e, src, node) {
    if (e.button !== 0 || !Game.canEdit(src)) return;
    this.drag = {
      src,
      node,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      pointer: e.pointerId,
    };
  },
  dropTarget(e, src) {
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    // A standing unit extends over the row behind it. Hero placement follows
    // the ground hex, while equipment still targets the visible unit body.
    if (src.type !== "item" && hit?.closest("#arena") &&
        !hit.closest("#bench")) {
      const hex = document.elementsFromPoint(e.clientX, e.clientY)
        .find((node) => node.matches(".hex"));
      if (hex) return hex.matches(".player") ? hex : null;
      // Do not fall back to an overlapping board unit outside a ground hex.
      if (hit.closest("#unitLayer")) return null;
    }
    return hit?.closest("[data-drop]") || null;
  },
  pointerMove(e) {
    if (!this.drag || e.pointerId !== this.drag.pointer) return;
    const d = this.drag;
    if (
      !d.active &&
      Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 6
    ) {
      d.active = true;
      this.hideTip();
      $("#app").classList.add("dragging");
      d.node.classList.add("drag-origin");
      const u = Game.get(d.src),
        img =
          d.src.type === "item"
            ? ITEMS[G.items[d.src.idx]]?.icon
            : u
              ? HEROES[u.heroId].portrait
              : null;
      if (u && d.src.type !== "item") {
        const sell = $("#shopSellZone");
        sell.innerHTML = `<span class="sell-drag-title">松手出售英雄</span><strong>${esc(HEROES[u.heroId].name)} <span>${"★".repeat(u.star)}</span></strong><b>＋${Game.sellPrice(u)} 金币</b><small>${u.items.length ? "装备将返还装备区 · " : ""}移出招募栏或按 Esc 取消</small>`;
        sell.hidden = false;
        $(".shop-dock").classList.add("selling");
        $(".shop-dock").dataset.drop = JSON.stringify({ type: "sell" });
      }
      d.ghost = make("div", "pointer-ghost", img ? `<img src="${img}">` : "");
      document.body.append(d.ghost);
    }
    if (d.active) {
      e.preventDefault();
      d.ghost.style.left = e.clientX + "px";
      d.ghost.style.top = e.clientY + "px";
      document
        .querySelectorAll(".drop")
        .forEach((x) => x.classList.remove("drop"));
      const target = this.dropTarget(e, d.src);
      target?.classList.add("drop");
      const preview = target && this.equipPreviewTip(d.src, JSON.parse(target.dataset.drop));
      if (preview) this.showTip(e, preview);
      else this.hideTip();
    }
  },
  pointerUp(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (d.active) {
      const target = this.dropTarget(e, d.src);
      if (target) {
        const dst = JSON.parse(target.dataset.drop);
        if (dst.type === "sell" && d.src.type !== "item") Game.sell(d.src);
        else if (dst.type === "inventory" && d.src.type === "item")
          Game.craft(d.src.idx, dst.idx);
        else if (["bench", "board"].includes(dst.type)) Game.move(d.src, dst);
      }
      this.suppressClick = true;
      setTimeout(() => (this.suppressClick = false), 0);
    }
    this.cancelDrag();
  },
  cancelDrag() {
    this.hideTip();
    const dock = $(".shop-dock");
    dock.classList.remove("selling");
    delete dock.dataset.drop;
    $("#shopSellZone").hidden = true;
    $("#shopSellZone").innerHTML = "";
    if (this.drag) {
      this.drag.node.classList.remove("drag-origin");
      this.drag.ghost?.remove();
      this.drag = null;
    }
    $("#app")?.classList.remove("dragging");
    document
      .querySelectorAll(".drop")
      .forEach((x) => x.classList.remove("drop"));
  },
  renderCarousel() {
    const panel = $("#carousel");
    panel.hidden = G.phase !== "carousel";
    if (panel.hidden) return;
    panel.innerHTML = `<div class="carousel-heading"><span class="eyebrow">THE CONVERGENCE</span><h1>共享选秀</h1><p>${G.round === 0 ? "从一位英雄开始，组建属于你的阵容" : "血量较低的弈士优先选取 · 灰色英雄已被带走"}</p></div><div class="carousel-ring"></div><div class="carousel-center">选择你的弈子</div><div class="carousel-footer">点击英雄带回棋盘 · 英雄携带的装备会一同获得</div>`;
    G.carousel.forEach((c, i) => {
      const h = HEROES[c.heroId],
        angle = (i / G.carousel.length) * Math.PI * 2 - Math.PI / 2;
      const d = make("button", "carousel-card" + (c.taken ? " taken" : ""));
      d.style.setProperty("--cost", COST_COLORS[h.cost]);
      d.style.left = 570 + Math.cos(angle) * 365 + "px";
      d.style.top = 310 + Math.sin(angle) * 145 + "px";
      d.disabled = c.taken;
      d.innerHTML = `<img class="carousel-portrait" src="${h.portrait}" alt="${h.name}"><img class="carousel-item" src="${ITEMS[c.item].icon}" alt="${ITEMS[c.item].name}"><strong>${h.name}</strong><small>${c.taken ? esc(c.owner) : ITEMS[c.item].name}</small>`;
      d.onclick = () => Game.chooseCarousel(i);
      this.tip(d, () => this.heroTip(h, 1, [c.item]));
      panel.append(d);
    });
  },
  // Hextech augment / Anomaly selection overlay (non-blocking: timer keeps running).
  renderModeChoice() {
    const panel = $("#modeChoice"), c = G.choice;
    panel.hidden = !c || !["prep", "combat"].includes(G.phase);
    if (panel.hidden) return;
    if (c.kind === "augment") {
      panel.innerHTML = `<div class="choice-title"><span class="eyebrow">HEXTECH AUGMENT</span><h2>选择${AUGMENT_TIERS[c.tier]}海克斯强化</h2></div><div class="choice-cards">${c.options.map((id, i) => `<button class="choice-card t${c.tier}" data-pick="${i}"><i class="hex-gem"></i><b>${AUGMENTS[id].name}</b><span>${esc(AUGMENTS[id].desc)}</span></button>`).join("")}</div><div class="choice-foot"><button id="choiceReroll" ${c.rerolls > 0 ? "" : "disabled"}>↻ 重随强化（剩余 ${c.rerolls}）</button><span>备战结束前未选择将自动选第一项</span></div>`;
      panel.querySelectorAll("[data-pick]").forEach((b) => (b.onclick = () => Modes.pickAugment(Number(b.dataset.pick))));
      $("#choiceReroll").onclick = () => Modes.rerollAugments();
      return;
    }
    const targets = Modes.anomalyTargets();
    panel.innerHTML = `<div class="choice-title"><span class="eyebrow">ANOMALY LAB</span><h2>${c.pick === null ? "选择一种异变" : `为「${ANOMALIES[c.options[c.pick]].name}」选择英雄`}</h2></div><div class="choice-cards">${c.options.map((id, i) => `<button class="choice-card t3 ${c.pick === i ? "picked" : ""}" data-anomaly="${i}"><i class="hex-gem"></i><b>${ANOMALIES[id].name}</b><span>${esc(ANOMALIES[id].desc)}</span></button>`).join("")}</div>${c.pick === null ? "" : `<div class="choice-targets">${targets.map((r) => `<button data-target="${r.unit.uid}" title="${HEROES[r.unit.heroId].name}"><img src="${HEROES[r.unit.heroId].portrait}" alt=""><span>${HEROES[r.unit.heroId].name} ${"★".repeat(r.unit.star)}</span></button>`).join("") || "<span>没有可注入的英雄</span>"}</div>`}<div class="choice-foot"><span>异变永久绑定该英雄（升星保留，出售消失）。未选择将自动注入最强上阵英雄。</span></div>`;
    panel.querySelectorAll("[data-anomaly]").forEach((b) => (b.onclick = () => Modes.chooseAnomaly(Number(b.dataset.anomaly))));
    panel.querySelectorAll("[data-target]").forEach((b) => (b.onclick = () => Modes.applyAnomaly(c.pick, Number(b.dataset.target))));
  },
  renderEnd() {
    const panel = $("#endScreen");
    panel.hidden = G.phase !== "over";
    if (panel.hidden) return;
    panel.innerHTML = `<div class="end-content"><span class="eyebrow">对局结束</span><div class="rank-number">#${G.rank}</div><h1>${G.rank === 1 ? "大吉大利，今晚吃鸡" : "下一局，再战"}</h1><p>本局抵达 ${roundName(G.round)} · ${G.history.filter((h) => h.win).length} 场近期胜利</p><button class="primary" id="again">再来一局</button></div>`;
    $("#again").onclick = () => Game.newGame();
  },
  heroStats(def, unit = null) {
    if (unit?.fid && unit.maxHp !== undefined) return unit;
    const board = Game.boardSpecs();
    const index = unit ? board.findIndex(s => s.uid === unit.uid) : -1;
    if (index >= 0) {
      const live = G.phase === "combat" && Game.engine?.units.find(s => s.side === 0 && s.uid === unit.uid);
      if (live && def.star === unit.star) return live;
      board[index] = { ...board[index], ...def };
      return new CombatEngine(board, [], { visual: false, rng: () => 0.5 }).units[index];
    }
    return new CombatEngine([], [], { visual: false, rng: () => 0.5 }).make(def, 0, { x: 3, y: 4 });
  },
  heroTip(h, star = 1, items = [], unit = null) {
    const def = { heroId: h.id, star, items },
      stats = this.heroStats(def, unit),
      base = new CombatEngine([], [], { visual: false, rng: () => 0.5 }).make({ ...def, items: [] }, 0, { x: 3, y: 4 });
    const value = (label, current, original, digits = 0) => {
      const delta = current - original;
      return `<span><em>${label}</em>${current.toFixed(digits)}${Math.abs(delta) >= 0.5 * 10 ** -digits ? `<small class="stat-bonus"> (${delta > 0 ? "+" : ""}${delta.toFixed(digits)})</small>` : ""}</span>`;
    };
    const fields = [["生命", stats.maxHp, base.maxHp], ["攻击", stats.atk, base.atk],
      ["攻速", stats.as * (1 + stats.asBonus), base.as, 2], ["护甲", stats.armor, base.armor],
      ["魔抗", stats.mr, base.mr], ["法强", stats.ap * 100, 100],
      ["暴击率 %", stats.crit * 100, base.crit * 100], ["暴击伤害 %", stats.critD * 100, base.critD * 100],
      ["增伤 %", stats.amp * 100, 0], ["格挡", stats.block || 0, 0], ["射程", stats.range, base.range],
      ["吸血 %", stats.vamp * 100, 0], ["减伤 %", stats.reduce * 100, 0],
      ["法力回复", stats.regen, 0], ["护盾", stats.effects.filter(e => e.type === "shield" && e.t > 0).reduce((n, e) => n + e.value, 0), 0]];
    const onBoard = unit && Game.boardSpecs().some(s => s.uid === unit.uid);
    const live = G.phase === "combat" && (unit?.fid || (onBoard && star === unit.star));
    return `<div class="tip-title"><img src="${h.portrait}"><div>${h.name} <span style="font-size:12px;color:${COST_COLORS[h.cost]}">${"★".repeat(star)}</span><small>${unitTraits(def).map((t) => TRAITS[t].name).join(" · ")}　◉ ${h.cost}</small></div></div><div class="tip-stats">${fields.map(f => value(...f)).join("")}</div><div class="tip-skill"><h4>${h.skill.icon ? `<img src="${h.skill.icon}">` : ""}${h.skill.name || "选牌"} <span style="margin-left:auto;color:#73c9d1;font-size:10px">${Math.round(stats.mana)}/${stats.manaMax}</span></h4>${skillDesc(h, star)}</div>${items.length ? `<div class="tip-recipe">${items.map(itemImage).join("")}</div>` : ""}<div class="tip-note">${live ? "战斗属性（查看时）" : onBoard ? "上阵属性：含装备、羁绊及站位加成" : unit ? "备战席属性：含装备，上阵后计算羁绊" : "图鉴基础属性"} · 括号为相对当前星级基础值的加成。触发型效果在战斗中生效；人口升级不直接增加棋子属性。</div>`;
  },
  itemTip(id) {
    const i = ITEMS[id];
    return `<div class="tip-title">${itemImage(id)}<div>${i.name}<small>${i.recipe.length ? "合成装备" : "基础装备"}</small></div></div><p style="color:#e2cc91">${esc(i.basic)}</p><p>${esc(i.desc)}</p>${i.recipe.length ? `<div class="tip-recipe">${itemImage(i.recipe[0])} + ${itemImage(i.recipe[1])}</div>` : '<div class="tip-note">拖给英雄佩戴，或与另一件基础装备合成。</div>'}`;
  },
  equipPreviewTip(src, dst) {
    if (src?.type !== "item" || !Game.canManage()) return null;
    const id = G.items[src.idx];
    if (!id) return null;
    if (dst.type === "inventory") {
      if (src.idx === dst.idx) return null;
      const result = Game.craftPreview(src.idx, dst.idx);
      return result ? `<div class="craft-preview-title">合成预览 · 松手或点击合成</div>${this.itemTip(result)}` : '<div class="craft-preview-title">这两件装备不能合成</div>';
    }
    if (!["board", "bench"].includes(dst.type)) return null;
    if (!Game.canEdit(dst)) return '<div class="craft-preview-title">战斗中请在备战席装备，或等待战斗结束</div>';
    const unit = Game.get(dst);
    if (!unit) return null;
    const copy = { ...unit, items: [...unit.items] };
    if (!Game.equipOn(copy, id, false)) return '<div class="craft-preview-title">无法装备：装备格已满或羁绊重复</div>';
    const changed = copy.items.find((item, i) => unit.items[i] !== item) || id;
    return `<div class="craft-preview-title">${changed !== id ? "合成预览" : "装备预览"} · ${HEROES[unit.heroId].name}</div>${this.itemTip(changed)}`;
  },
  tip(node, html) {
    node.tipContent = html;
    if (node.tipBound) return;
    node.tipBound = true;
    node.addEventListener("mouseenter", (e) => {
      if (this.drag?.active) return;
      this.showTip(e, node.tipContent(), node);
    });
    node.addEventListener("mousemove", (e) => this.moveTip(e));
    node.addEventListener("mouseleave", () => this.hideTip());
    node.addEventListener("pointerdown", () => this.hideTip());
  },
  showTip(e, html, anchor = null) {
    const tip = $("#tooltip");
    this.tipAnchor = anchor;
    tip.innerHTML = html;
    tip.style.display = "block";
    this.moveTip(e);
  },
  moveTip(e) {
    const tip = $("#tooltip");
    if (tip.style.display !== "block") return;
    const r = tip.getBoundingClientRect();
    const anchor = this.tipAnchor;
    const panel = anchor?.closest(".left-sidebar, .right-sidebar");
    const gap = 12;
    let x = e.clientX + 18, y = e.clientY + 18;
    if (panel) {
      const p = panel.getBoundingClientRect(), a = anchor.getBoundingClientRect();
      x = panel.classList.contains("left-sidebar") ? p.right + gap : p.left - r.width - gap;
      y = a.top;
    } else if (anchor?.closest(".shop-dock")) {
      const a = anchor.getBoundingClientRect();
      x = a.left;
      y = a.top - r.height - gap;
    } else {
      if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 18;
      if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 18;
    }
    tip.style.left =
      Math.max(6, Math.min(innerWidth - r.width - 8, x)) + "px";
    tip.style.top =
      Math.max(6, Math.min(innerHeight - r.height - 8, y)) + "px";
  },
  hideTip() {
    this.tipAnchor = null;
    $("#tooltip").style.display = "none";
  },
  toast(text) {
    const d = make("div", "toast", esc(text));
    $("#toastWrap").append(d);
    while ($("#toastWrap").children.length > 4)
      $("#toastWrap").firstChild.remove();
    setTimeout(() => {
      d.classList.add("exit");
      setTimeout(() => d.remove(), 300);
    }, 2300);
  },
  dialog(title, body, after) {
    this.hideTip();
    this.blocking = true;
    this.previousFocus = document.activeElement;
    $("#dialog").hidden = false;
    $("#dialogTitle").textContent = title;
    $("#dialogBody").innerHTML = body;
    after?.();
    $("#closeDialog").focus();
  },
  closeDialog() {
    this.blocking = false;
    $("#dialog").hidden = true;
    this.previousFocus?.focus?.();
    this.previousFocus = null;
  },
  guide() {
    this.dialog(
      "玩法指南",
      `<div class="guide-grid"><article><h3>01 · 招募与站位</h3><p>商店招募英雄，拖到棋盘下半区上阵。也可以先点英雄，再点目标格。前排承伤、后排输出；上阵人数由等级决定。三个相同星级英雄自动合成更高星级。</p></article><article><h3>02 · 经营经济</h3><p>刷新商店消耗 2 金币，购买 4 经验消耗 4 金币。每存 10 金币获得 1 利息，上限 5。八名弈士共享有限卡池，出售返还英雄和装备。战斗中也可买牌、刷牌、买经验和整理备战席；升星下场生效。</p></article><article><h3>03 · 装备与羁绊</h3><p>将装备拖给英雄穿戴，每名英雄最多三件。两件小装备自动合成大装备，也可以在装备区点击两个小件合成。拖动悬停可预览成装和效果，松手合成，Esc 取消。相同英雄只计一次羁绊，纹章可增加羁绊。</p></article><article><h3>04 · 对局与选秀</h3><p>35 秒备战结束后自动开战，也可提前准备就绪。选秀中低血量弈士先选。野怪掉落法球，点击让小精灵前往，靠近自动拾取金币和装备；也可点击空地或右键地面移动。生命归零被淘汰，最后的幸存者获胜。</p></article></div><div class="guide-note"><b>玩法：</b>右上角「切换玩法」可选时空裂痕、福星、海克斯强化、狂暴模式、星系漫游、异变实验室，各自独立存档；左侧玩法面板可查看当前玩法规则。<br><b>快捷键：</b> D 刷新商店 · F 购买经验 · E 出售选中英雄 · 空格开战 · Esc 关闭面板<br>这是本地练习版，对手为电脑。英雄、羁绊、配方及图标来自<a href="https://jcc.qq.com/#/hero" target="_blank" rel="noreferrer">金铲铲官网</a>的时空裂痕数据快照。当前采用平面棋盘和肖像棋子，野怪数值、部分技能时序与装备细节为本地模拟；未包含原作三维模型、骨骼动画和联网服务。</div>`,
    );
  },
  versions() {
    const extra = Object.entries(MODE_INFO).map(([id, m]) => `<button class="version-card mode-card ${id}-card" data-version="${id}"><span class="version-kicker">${m.kicker}</span><strong>${m.name}</strong><em class="mode-tagline">${m.tagline}</em><p>${m.desc}</p><span class="version-features">${m.features}</span><b>${GameVersions.current === id ? '当前玩法 · 返回对局' : `进入${m.name} →`}</b></button>`).join("");
    this.dialog("选择你的玩法", `<p class="version-intro">六种自走棋玩法，六份独立进度；另有独立的海克斯大乱斗单机模式。切换会自动保存当前对局；战斗中的对局恢复到本回合备战。</p><div class="version-grid six"><button class="version-card rift-card" data-version="rift"><span class="version-kicker">CLASSIC · 经典</span><strong>时空裂痕</strong><em class="mode-tagline">原汁原味的八人对局</em><p>熟悉的八人对局，58 位英雄。经营阵容，争夺最后的胜利。</p><span class="version-features">经典羁绊 · 豪侠宝箱 · 原有进度</span><b>${GameVersions.current === 'rift' ? '当前玩法 · 返回对局' : '进入时空裂痕 →'}</b></button><button class="version-card fortune-card" data-version="fortune"><span class="version-kicker">FORTUNE · 福星</span><strong>福星临门</strong><em class="mode-tagline">连败攒福，一波收菜</em><p>攒一场连败，等一次逆转。集齐福星与天选，赢下战斗大收菜。</p><span class="version-features">3 / 6 福星 · 二星天选 · 独立存档</span><b>${GameVersions.current === 'fortune' ? '当前玩法 · 返回对局' : '进入福星版本 →'}</b></button>${extra}<a class="version-card mode-card aram-card" href="aram.html"><span class="version-kicker">ARAM · 嚎哭深渊</span><strong>海克斯大乱斗</strong><em class="mode-tagline">亲自上场的 5v5 单线乱斗</em><p>不再是下棋：右键走位、QWER 放技能，操控 58 位英雄之一在冰桥上与人机对战。3 / 7 / 11 / 15 级各选一个海克斯强化，推掉水晶枢纽获胜。</p><span class="version-features">58 位英雄 · 38 种强化 · 3D 战场 · 独立页面</span><b>进入海克斯大乱斗 →</b></a></div><p class="version-note">新玩法参考云顶之翼历代经典机制（海克斯强化、狂暴模式、银河星系、异变）进行本地改编，数值为本地设计，并非官方复刻。</p>`, () => {
      document.querySelectorAll('[data-version]').forEach(button => button.onclick = () => {
        if (button.dataset.version === GameVersions.current) this.closeDialog();
        else Game.switchVersion(button.dataset.version);
      });
    });
  },
  fortuneGuide() {
    this.dialog("福星 · 收菜手册", `<div class="fortune-rules"><h3>先凑三福，再等逆转</h3><p>塔姆（1费）、安妮（2费）、卡特琳娜（3费）、金克丝（3费）、瑟庄妮（4费）。相同英雄只计一次，福星天选额外 +1，五名英雄配天选即可六福。</p><h3>天选从商店招募</h3><p>未持有天选时，每次刷新有 40% 概率尝试将一张福星牌变为天选（需要卡池还有两张）。直接二星，花费三张一星的价格，占用三张卡池；出售后可再次遇到，升三星保留天选。</p><h3>连败积累，获胜收菜</h3><p>${TRAITS.fortune.effects.join('</p><p>')}</p><p>${TRAITS.fortune.desc}</p><p>平局按失败积累。胜利后积累清零；奖励进入福袋，点击领取后才计入金币与利息。奖励数值与技能为本地改编。</p></div>`);
  },
  catalog() {
    this.dialog(
      "英雄图鉴",
      `<div class="catalog-controls"><input id="heroSearch" placeholder="搜索英雄或羁绊" aria-label="搜索英雄"><select id="heroCost" aria-label="按费用筛选"><option value="0">全部费用</option>${[1, 2, 3, 4, 5].map((i) => `<option value="${i}">${i} 费英雄</option>`).join("")}</select><span id="heroTotal">58 位英雄</span></div><div class="hero-grid" id="heroGrid"></div>`,
      () => {
        const update = () => {
          const search = $("#heroSearch").value.trim(),
            cost = Number($("#heroCost").value),
            list = Object.values(HEROES).filter(
              (h) =>
                (!cost || cost === h.cost) &&
                (!search ||
                  h.name.includes(search) ||
                  h.id.toLowerCase().includes(search.toLowerCase()) ||
                  h.traits.some((t) => TRAITS[t].name.includes(search))),
            );
          $("#heroTotal").textContent = list.length + " 位英雄";
          $("#heroGrid").innerHTML = "";
          for (const h of list) {
            const d = make(
              "button",
              "hero-tile",
              `<img src="${h.splash}" loading="lazy" alt="${h.name}"><strong>${h.name}<span style="float:right;color:${COST_COLORS[h.cost]}">◉ ${h.cost}</span></strong><small>${h.traits.map((t) => TRAITS[t].name).join(" · ")}</small>`,
            );
            d.style.setProperty("--cost", COST_COLORS[h.cost]);
            d.onclick = () => this.heroDetail(h.id);
            $("#heroGrid").append(d);
          }
        };
        $("#heroSearch").oninput = update;
        $("#heroCost").onchange = update;
        update();
      },
    );
  },
  heroDetail(id, star = 1, unit = null) {
    const h = HEROES[id];
    if (!h) return;
    this.dialog(
      h.name,
      `<div class="hero-detail"><img class="hero-detail-art" src="${h.splash}"><div><div class="star-choice">${[1, 2, 3].map((s) => `<button data-star="${s}" class="${s === star ? "active" : ""}">${"★".repeat(s)}</button>`).join("")}</div><div id="heroDetailStats">${this.heroTip(h, star, unit?.items || [], unit)}</div><p>剩余卡池：${G.pool[id]} 张<br>右键英雄可查看详情，选中英雄后按 E 出售。</p><button class="subtle-button" id="backCatalog">← 返回英雄图鉴</button></div></div>`,
      () => {
        document.querySelectorAll("[data-star]").forEach(
          (b) =>
            (b.onclick = () => {
              document
                .querySelectorAll("[data-star]")
                .forEach((x) => x.classList.toggle("active", x === b));
              $("#heroDetailStats").innerHTML = this.heroTip(
                h,
                Number(b.dataset.star),
                unit?.items || [], unit,
              );
            }),
        );
        $("#backCatalog").onclick = () => this.catalog();
      },
    );
  },
  recipes() {
    const base = BASE_ITEMS.filter((id) => id !== "1010");
    this.dialog(
      "装备合成图鉴",
      `<p class="recipe-description">行与列分别代表两件基础装备。点击交叉处查看合成结果及效果。</p><div class="recipe-details" id="recipeDetails">${this.recipeDetail("2010")}</div><table class="recipe-grid"><thead><tr><th>＋</th>${base.map((id) => `<th>${itemImage(id)}</th>`).join("")}</tr></thead><tbody>${base
        .map(
          (a) =>
            `<tr><th>${itemImage(a)}</th>${base
              .map((b) => {
                const id = RECIPES[[a, b].sort().join("+")];
                return `<td>${id ? `<button data-recipe="${id}" aria-label="${ITEMS[id].name}">${itemImage(id)}</button>` : "—"}</td>`;
              })
              .join("")}</tr>`,
        )
        .join("")}</tbody></table>`,
      () => {
        document.querySelectorAll("[data-recipe]").forEach((b) => {
          b.onclick = () =>
            ($("#recipeDetails").innerHTML = this.recipeDetail(
              b.dataset.recipe,
            ));
          this.tip(b, () => this.itemTip(b.dataset.recipe));
        });
      },
    );
  },
  recipeDetail(id) {
    const i = ITEMS[id];
    return `${itemImage(id)}<div><h3>${i.name}</h3><p>${esc(i.basic)}<br>${esc(i.desc)}</p></div>`;
  },
  beginCombat(engine) {
    this.cancelDrag();
    $("#app").classList.add("combat-active");
    $("#unitLayer").innerHTML = "";
    this.combatEls.clear();
    this.fx = [];
    SkillFX.reset();
    this.renderLoot();
    this.renderBench();
    this.renderShop();
    this.renderItems();
    this.syncSelection();
    for (const u of engine.units) this.addCombatUnit(u);
    const banner = $("#battleBanner");
    banner.textContent = "战斗开始";
    banner.classList.remove("show");
    void banner.offsetWidth;
    banner.classList.add("show");
  },
  addCombatUnit(u) {
    const d = this.unitEl(u, null, u.side),
      p = Hex.point(u.x, u.y);
    d.style.left = p.x + "px";
    d.style.top = p.y + "px";
    $("#unitLayer").append(d);
    this.combatEls.set(u.fid, d);
  },
  combatFrame(engine, dt) {
    const now = performance.now();
    for (const u of engine.units) {
      const d = this.combatEls.get(u.fid);
      if (!d) continue;
      // Cache child nodes and last written values: no per-frame queries or
      // redundant style writes (each write can invalidate layout/paint).
      const c = (d.combatCache ??= {});
      if (!c.hp) {
        c.hp = d.querySelector(".unit-health");
        c.mana = d.querySelector(".unit-mana");
      }
      const key = u.x * 16 + u.y;
      if (c.pos !== key) {
        c.pos = key;
        const p = Hex.point(u.x, u.y);
        d.style.left = p.x + "px";
        d.style.top = p.y + "px";
        d.style.zIndex = 5 + u.y;
      }
      const hp = Math.max(0, Math.round((u.hp / u.maxHp) * 200) / 2);
      if (c.hpw !== hp) c.hp.style.width = (c.hpw = hp) + "%";
      const mana = u.manaMax ? Math.round((u.mana / u.manaMax) * 50) * 2 : 0;
      if (c.mw !== mana) c.mana.style.width = (c.mw = mana) + "%";
      const flags =
        (u.alive ? 0 : 1) |
        (engine.has(u, "stun") ? 2 : 0) |
        (engine.has(u, "shield") ? 4 : 0) |
        (engine.has(u, "immune") || engine.has(u, "immortal") ? 8 : 0) |
        (c.attackUntil > now ? 16 : 0) |
        (c.castUntil > now ? 32 : 0) |
        (engine.has(u, "burn") ? 64 : 0) |
        (engine.has(u, "slow") || engine.has(u, "root") ? 128 : 0);
      if (c.flags !== flags) {
        c.flags = flags;
        d.classList.toggle("dead", !!(flags & 1));
        d.classList.toggle("stunned", !!(flags & 2));
        d.classList.toggle("shielded", !!(flags & 4));
        d.classList.toggle("immune", !!(flags & 8));
        d.classList.toggle("attacking", !!(flags & 16));
        d.classList.toggle("casting", !!(flags & 32));
        d.classList.toggle("burning", !!(flags & 64));
        d.classList.toggle("slowed", !!(flags & 128));
      }
    }
    for (const e of engine.events.splice(0)) this.consumeEvent(e);
    this.drawFx(dt);
    this.updateTimer();
    if (this.damageTab && Math.floor(engine.time * 5) !== this.damageTick) {
      this.damageTick = Math.floor(engine.time * 5);
      this.renderDamage(engine);
    }
  },
  color(u) {
    if (!u) return "#edd397";
    if (u.traits?.includes("r5")) return "#86d8ff";
    if (u.traits?.includes("r1")) return "#ec9774";
    if (u.traits?.includes("r10")) return "#bf98ff";
    if (u.traits?.includes("j10")) return "#a8a2ff";
    if (u.traits?.includes("r6")) return "#f0d982";
    return u.side ? "#eb9d85" : "#a3e0c0";
  },
  consumeEvent(e) {
    window.Characters3D?.event(e);
    const F = SkillFX,
      u = e.unit,
      color = this.color(u),
      d = u ? this.combatEls.get(u.fid) : null;
    if (e.type === "spawn") {
      this.addCombatUnit(u);
      const p = F.P(u, 30);
      F.burst(p.x, p.y, color, 12, 120, 0.6, 16, { grow: 1 });
      return;
    }
    if (!u) return;
    const p = F.P(u, 40);
    if (e.type === "cast") {
      if (d) (d.combatCache ??= {}).castUntil = performance.now() + 550;
      F.banner(u, e.name, heroColor(u.heroId));
      F.flash(p.x, p.y + 10, 42, heroColor(u.heroId), 0.4);
      AudioFX.play("cast");
      return;
    }
    if (e.type === "skill") {
      const recipe = SKILL_RECIPES[e.hero];
      try {
        recipe?.(F, e, u, heroColor(e.hero));
      } catch (error) {
        console.warn("skill fx", e.hero, error);
      }
      return;
    }
    if (e.type === "damage" && e.amount >= 2) {
      // Tiny damage-over-time ticks are merged by the threshold above.
      const col = e.crit ? "#ffe696" : e.kind === "magic" ? "#8fd8ff" : e.kind === "true" ? "#ffffff" : "#ffb38a";
      F.text(p.x + (Math.random() - 0.5) * 34, p.y - 30, Math.round(e.amount) + (e.crit ? "!" : ""), col,
        e.crit ? 20 : e.amount > 400 ? 17 : 14, { pop: e.crit || e.amount > 400 });
      return;
    }
    if (e.type === "heal" && e.amount >= 8) {
      F.text(p.x + (Math.random() - 0.5) * 30, p.y - 30, "+" + Math.round(e.amount), "#9eeaa7", 13);
      if (Math.random() < 0.5) F.burst(p.x, p.y + 20, "#9eeaa7", 4, 40, 0.6, 10, { up: 60 });
      return;
    }
    if (e.type === "text") {
      F.text(p.x, p.y - 34, e.text, "#f1dfa6", 14);
      return;
    }
    if (e.type === "shield") {
      F.ring(p.x, p.y + 30, 34, "#9cf4ff", 0.4, 3);
      return;
    }
    if (e.type === "attack") {
      if (d) (d.combatCache ??= {}).attackUntil = performance.now() + 220;
      const t = e.target, style = HERO_STYLE[u.heroId]?.[1] || (e.ranged ? "orb" : "slash");
      const col = u.heroId ? heroColor(u.heroId) : color, q = F.P(t, 36);
      if (e.ranged) {
        const kind = { arrow: "arrow", bullet: "bullet", card: "card", axe: "axe", shuriken: "shuriken", spin: "spin" }[style] || "orb";
        F.shot(F.P(u, 44), q, col, 0.28, { kind, size: kind === "orb" ? 7 : 8, trail: F.quality > 0.5,
          hit: (h) => F.burst(h.x, h.y, col, 3, 80, 0.25, 8) });
      } else F.arcSlash(q.x, q.y, 26, col, 0.2, { width: 5, start: Math.random() * 2 - 3 });
      return;
    }
    if (e.type === "area") {
      const c = F.P(e.center, 0);
      F.ring(c.x, c.y, 55 * (e.radius || 1), heroColor(u.heroId) || color, 0.5, 3);
      return;
    }
    if (e.type === "bolt") {
      const q = F.P(e.target, 40);
      if (e.source?.heroId === "Brand")
        F.shot(p, q, "#ff7a2a", 0.2, { kind: "orb", size: 12, hit: (h) => F.burst(h.x, h.y, "#ff9a3a", 8, 120, 0.4, 12) });
      else F.lightning(p, q, "#bfe8ff", 0.3);
      return;
    }
    if (e.type === "beam") {
      // Heroes with a dedicated recipe draw their own beam.
      if (!SKILL_RECIPES[u.heroId]) F.beam(p, F.P(e.target, 40), color, 8, 0.4);
      return;
    }
    if (e.type === "dash") {
      F.dash(e.from, u, heroColor(u.heroId) || color, { life: 0.3, width: 10 });
      return;
    }
    if (e.type === "death") {
      const col = u.side ? "#f39990" : "#84d8d8";
      F.pillar(p.x, p.y + 40, col, 0.8, 120, 22);
      F.burst(p.x, p.y, col, 14, 60, 1.1, 12, { up: 90, drag: 1 });
    }
  },
  drawFx(dt) {
    SkillFX.update(this.ctx, dt, G?.phase === "combat" ? G.speed : 1);
  },
};
