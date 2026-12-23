// Real-browser check of the 3D arena with actual mouse and keyboard input.
// Usage: npm start (another terminal), then
//   node scripts/verify-arena.cjs [baseUrl] — screenshots go to tmp/verify/.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.argv[2] || 'http://127.0.0.1:8765/';
const out = 'tmp/verify/';
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|willReadFrequently|favicon/.test(m.text())) errors.push(m.text()); });
  const shot = (n) => page.screenshot({ path: `${out}${n}.jpg`, type: 'jpeg', quality: 88 });
  const wait = (ms) => page.waitForTimeout(ms);
  const ev = (f, a) => page.evaluate(f, a);
  const fps = () => ev(() => new Promise((done) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t > 2000 ? done(Math.round((n * 1000) / (performance.now() - t))) : requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  const step = (s) => console.log('✓', s);

  await page.goto(base);
  await page.waitForFunction(() => window.Arena3D?.ready3d && !document.querySelector('#home').hidden);
  await wait(1500);
  await shot('01-home');
  console.log('fps home', await fps());
  await page.click('[data-legend="ember"]');
  await page.click('#homeGo');
  await page.waitForSelector('.choice-card');
  await wait(900);
  await page.click('.choice-card >> nth=1');
  assert.ok(await ev(() => !!G.portal && G.tactician === 'ember'), 'portal and tactician');
  step('home → tactician → portal');

  await ev(() => Arena3D.ready(G.carousel.map((c) => c.heroId)));
  await wait(1200);
  await shot('02-carousel');
  const card = await page.locator('.carousel-card').nth(3).boundingBox();
  await page.mouse.click(card.x + card.width / 2, card.y + card.height / 2);
  await page.waitForFunction(() => G.phase === 'prep');
  step('moving carousel card picked by mouse');

  // Economy with the keyboard, then drag a bench piece onto the board.
  await ev(() => { G.gold = 90; UI.render(); });
  const shop = await ev(() => G.shop.join());
  await page.keyboard.press('d');
  assert.notEqual(await ev(() => G.shop.join()), shop);
  for (let i = 0; i < 3; i++) await page.click('.shop-card >> nth=0');
  for (let i = 0; i < 3; i++) await page.keyboard.press('f');
  await ev(() => Arena3D.ready(Game.refs().map((r) => r.unit.heroId)));
  await wait(900);
  const bench = await ev(() => { const i = G.bench.findIndex(Boolean); const b = View.bench(i), p = View.project(b.x, 0.6, b.z); return { ...p, i, uid: G.bench[i].uid }; });
  const cell = await ev(() => Hex.point(5, 5));
  await page.mouse.move(bench.x, bench.y);
  await page.mouse.down();
  await page.mouse.move(cell.x - 60, cell.y + 20, { steps: 10 });
  await wait(250);
  await shot('03-drag');
  await page.mouse.move(cell.x, cell.y, { steps: 4 });
  await page.mouse.up();
  assert.equal(await ev(() => G.board['5,5']?.uid), bench.uid, 'dragged onto 5,5');
  step('bench → board drag lands on the hex under the cursor');
  // Swap by dragging the standing model itself.
  await wait(700);
  const body = await ev(() => { const w = View.world(5, 5); return View.project(w.x, 0.9, w.z); });
  const to = await ev(() => Hex.point(1, 6));
  await page.mouse.move(body.x, body.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 12 }); await page.mouse.up();
  assert.equal(await ev(() => G.board['1,6']?.uid), bench.uid, 'board → board');
  step('board → board drag');
  // Sell by dragging into the shop.
  const gold = await ev(() => G.gold), at = await ev(() => { const w = View.world(1, 6); return View.project(w.x, 0.9, w.z); });
  await wait(600);
  await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(800, 800, { steps: 10 });
  assert.ok(await page.locator('#shopSellZone').isVisible());
  await page.mouse.up();
  assert.ok(await ev((g) => G.gold > g && !G.board['1,6'], gold), 'sold');
  step('drag into the shop sells');

  // A late fight: aim a battle order with the mouse.
  await ev(() => {
    if (G.choice) Rhapsody.resolveAll();
    G.round = 18; G.level = 8; G.board = {};
    [['Leona', '3,4', 2], ['Garen', '2,4', 2], ['Aatrox', '4,4', 2], ['Ashe', '3,7', 2], ['MissFortune', '5,7', 1], ['Brand', '1,6', 2], ['Lux', '4,7', 3], ['Sejuani', '5,4', 2]].forEach(([id, k, s]) => (G.board[k] = { ...Game.unit(id), star: s, items: ['2010', '2034'] }));
    G.bots.forEach((b) => { b.level = 7; for (let i = 0; i < 5; i++) { b.gold = 80; Game.manageBot(b); } });
    Game.prepare(); Rhapsody.resolveAll(); UI.render();
  });
  await ev(() => Arena3D.ready([...Object.values(G.board), ...Game.preview()].map((u) => u.heroId)));
  await wait(1500);
  await shot('04-prep');
  console.log('fps prep', await fps());
  await page.keyboard.press('Space');
  await wait(2600);
  await page.keyboard.press('r');
  assert.ok(await ev(() => !!UI.aiming), 'aiming');
  const foe = await ev(() => { const u = Game.engine.alive(1)[0]; return Hex.point(u.x, u.y); });
  await page.mouse.move(foe.x, foe.y, { steps: 5 });
  await wait(300);
  await shot('05-aim');
  await page.mouse.click(foe.x, foe.y);
  assert.equal(await ev(() => Game.engine.orders[0].charges), 0, 'order spent');
  await wait(1050);
  await shot('06-meteor');
  step('battle order aimed and cast');
  console.log('fps battle', await fps());
  await wait(1500);
  await shot('07-battle');
  await page.waitForFunction(() => Game.engine?.done || G.phase !== 'combat', null, { timeout: 60000 });
  await wait(900);
  await shot('08-result');
  await page.waitForFunction(() => G.phase !== 'combat', null, { timeout: 15000 });
  step('battle resolved, back to ' + (await ev(() => G.phase)));
  await wait(800);
  console.log('heap MB', await ev(() => Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6)), 'quality', await ev(() => Arena3D.stage.quality));

  // Result screen.
  await ev(() => { G.choice = null; G.hp = 40; G.bots.forEach((b) => (b.hp = 0)); G.phase = 'over'; G.rank = 1; G.result = Profile.finish(G); UI.render(); });
  await wait(900);
  await shot('09-end');
  await page.click('#endHome');
  await wait(1200);
  await page.click('#homeMode');
  await wait(300);
  await shot('10-modes');
  await page.click('[data-version="rift"]');
  await wait(400);
  await page.click('#homeGo');
  await page.waitForFunction(() => G.mode === 'rift' && !UI.home);
  step('switch to the classic mode');
  await browser.close();
  if (errors.length) { console.log('console problems:\n' + [...new Set(errors)].slice(0, 12).join('\n')); process.exitCode = 1; } else step('no console errors');
})().catch((e) => { console.error(e); process.exit(1); });
