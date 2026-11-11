const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const load = (file) => import(pathToFileURL(path.join(__dirname, '..', 'js', 'aram', file)));
const OFFICIAL = new Function(fs.readFileSync(path.join(__dirname, '..', 'js', 'official-data.js'), 'utf8') + ';return OFFICIAL;')();
const manifest = require('../assets/models/manifest.json');

function seeded(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

test('aram: every official hero has a four-ability kit, a class and a 3D model', async () => {
  const { KITS, CLASSES, TEMPLATE_DESC } = await load('data.mjs');
  assert.deepEqual(Object.keys(OFFICIAL.heroes).sort(), Object.keys(KITS).sort());
  for (const [id, kit] of Object.entries(KITS)) {
    assert.ok(CLASSES[kit.cls], id + ' class');
    assert.ok(manifest[id], id + ' model');
    assert.equal(kit.kit.length, 4);
    for (const [name, tpl] of kit.kit) assert.ok(name && TEMPLATE_DESC[tpl], `${id} ${name} ${tpl}`);
  }
});

test('aram: augments and items reference valid data', async () => {
  const { AUGMENTS, ITEMS } = await load('data.mjs');
  assert.equal(new Set(AUGMENTS.map((a) => a.id)).size, AUGMENTS.length);
  for (const tier of [1, 2, 3]) assert.ok(AUGMENTS.filter((a) => a.tier === tier).length >= 8);
  for (const item of ITEMS) assert.ok(fs.existsSync(path.join(__dirname, '..', item.icon)), item.icon);
});

test('aram: every ability can be cast without throwing', async () => {
  const { Sim } = await load('sim.mjs');
  const { KITS } = await load('data.mjs');
  for (const heroId of Object.keys(KITS)) {
    const sim = new Sim({ heroes: OFFICIAL.heroes, roster: [{ heroId, team: 0, player: true }, { heroId: 'Garen', team: 1, player: true }], random: seeded(3) });
    const [me, foe] = sim.heroes;
    me.level = 18;
    sim.recalc(me);
    foe.x = me.x + 3;
    foe.z = me.z;
    foe.perm.hp = 50000;
    sim.recalc(foe);
    foe.hp = foe.maxHp;
    for (let slot = 0; slot < 4; slot++) {
      me.x = 0; // 远离泉水，避免对手被泉水击杀
      me.z = 0;
      me.dash = null;
      foe.x = me.x + 3;
      foe.z = me.z;
      assert.ok(sim.cast(me, slot, foe), `${heroId} slot ${slot}`);
      for (let i = 0; i < 150; i++) sim.step(1 / 30);
    }
    assert.ok(Number.isFinite(me.hp) && Number.isFinite(foe.hp) && foe.hp < foe.maxHp + 1, heroId);
  }
});

test('aram: bot matches finish with a winner and consistent state', async () => {
  const { Sim } = await load('sim.mjs');
  const { KITS } = await load('data.mjs');
  const ids = Object.keys(KITS);
  for (const seed of [11, 42]) {
    const rnd = seeded(seed);
    const pick = [...ids].sort(() => rnd() - 0.5).slice(0, 10);
    const sim = new Sim({ heroes: OFFICIAL.heroes, roster: pick.map((heroId, i) => ({ heroId, team: i % 2 })), random: rnd });
    while (sim.winner === null && sim.time < 3600) {
      sim.step(1 / 30);
      sim.events.length = 0;
    }
    assert.notEqual(sim.winner, null, `seed ${seed} should end, t=${sim.time}`);
    assert.equal(sim.structs[1 - sim.winner][4][0].alive, false);
    for (const h of sim.heroes) {
      assert.ok(h.level >= 3 && h.level <= 18 && Number.isFinite(h.gold) && Number.isFinite(h.maxHp), h.heroId);
      assert.ok(h.augs.length <= 4 && h.items.length <= 6 && new Set(h.augs).size === h.augs.length, h.heroId);
    }
    assert.equal(sim.kills[0] + sim.kills[1], sim.heroes.reduce((n, h) => n + h.deaths, 0));
  }
});

test('aram: augment offers can be rerolled and picked, items bought', async () => {
  const { Sim } = await load('sim.mjs');
  const sim = new Sim({ heroes: OFFICIAL.heroes, roster: [{ heroId: 'Ashe', team: 0, player: true }, { heroId: 'Garen', team: 1 }], random: seeded(9) });
  const p = sim.player;
  sim.rollOffers(p);
  assert.equal(new Set(p.offers).size, 3);
  assert.ok(sim.rerollAugment(p, 0) && sim.rerollAugment(p, 1));
  assert.equal(new Set(p.offers).size, 3);
  assert.equal(sim.rerollAugment(p, 2), false);
  const chosen = p.offers[1];
  assert.ok(sim.pickAugment(p, 1));
  assert.deepEqual(p.augs, [chosen]);
  assert.equal(p.augChoices, 0);
  const gold = p.gold;
  assert.ok(sim.buy(p, '1001'));
  assert.equal(p.items.length, 1);
  assert.equal(p.gold, gold - 900);
});
