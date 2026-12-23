const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

function setup() {
  const storage = new Map();
  const ctx = vm.createContext({ console, performance, structuredClone, setTimeout, clearTimeout,
    localStorage: { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v) },
    window: { addEventListener() {} }, requestAnimationFrame() {}, document: {} });
  for (const name of ['official-data', 'data', 'modes', 'rhapsody', 'combat', 'profile']) vm.runInContext(fs.readFileSync(`js/${name}.js`, 'utf8'), ctx);
  vm.runInContext('const UI = new Proxy({}, {get: (o,k) => o[k] || (()=>{})});', ctx);
  vm.runInContext(fs.readFileSync('js/game.js', 'utf8'), ctx);
  const run = src => vm.runInContext(src, ctx);
  run(`GameVersions.configure('rhapsody');
    function fresh(legend='bubble'){Profile.data.legend=legend;Game.newGame();G.muted=true;}
    function poolCheck() {
      const count={...G.pool}, add=u=>count[u.heroId]+=3**(u.star-1);
      Game.refs().forEach(r=>add(r.unit)); G.rewards.forEach(add); G.bots.forEach(b=>b.roster.forEach(add));
      G.shop.forEach(id=>{if(id)count[id]++;});
      if(G.phase==='carousel')G.carousel.filter(c=>!c.taken).forEach(c=>count[c.heroId]++);
      for(const h of Object.values(HEROES))if(count[h.id]!==POOL_SIZE[h.cost]||G.pool[h.id]<0)throw Error(h.id+' pool '+count[h.id]+' round '+G.round+' portal '+G.portal);
    }
    // Resolve choices at random so every branch gets exercised.
    function choose() {
      for(let i=0;G.choice&&i<20;i++){
        const c=G.choice, n=Math.floor(Math.random()*c.options.length);
        if(c.kind==='portal')Rhapsody.pickPortal(n);
        else if(c.kind==='augment'){if(Math.random()<.3)Modes.rerollAugments();Modes.pickAugment(n);}
        else if(c.kind==='forge')Rhapsody.pickForge(n);
        else if(c.kind==='event'){if(!Rhapsody.pickEvent(n))Rhapsody.pickEvent(c.options.length-1);}
        else Rhapsody.resolveAll();
        poolCheck();
      }
      if(G.choice)throw Error('stuck choice '+G.choice.kind);
    }
    function playMatch(limit=70) {
      let fights=0;
      while(G.phase!=='over'&&fights<limit){
        choose();
        if(G.phase==='carousel')Game.chooseCarousel(G.carousel.findIndex(c=>!c.taken));
        if(G.phase==='prep'){choose();Rhapsody.checkQuest();Game.collectLoot();
          for(let i=0;i<5;i++)Game.buy(i); if(G.gold>30)Game.rollShop(); for(let i=0;i<5;i++)Game.buy(i);
          Game.autoDeploy();if(G.gold>=12)Game.buyXp();
          while(G.items.length){const u=Object.values(G.board).find(x=>x.items.length<3);if(!u||!Game.equipOn(u,G.items[0]))break;G.items.shift();}
          poolCheck();Game.startBattle();Game.engine.run();Game.finishBattle();poolCheck();fights++;}
      }
      if(G.phase!=='over'||fights<4)throw Error('match incomplete '+fights);
      return fights;
    }`);
  return { run, storage };
}

test('rhapsody: full matches with every tactician terminate and conserve the shared pool', () => {
  const { run } = setup();
  run(`for(const id of Object.keys(TACTICIANS)){fresh(id);playMatch();if(!G.result)throw Error('no profile result');}`);
});
test('rhapsody: every portal is playable', () => {
  const { run } = setup();
  run(`for(const id of Object.keys(PORTALS)){fresh();G.choice={kind:'portal',options:[id]};Rhapsody.pickPortal(0);if(G.portal!==id)throw Error('portal');playMatch();}`);
});
test('rhapsody: every battle order can be cast by hand once and resolves without NaN', () => {
  const { run } = setup();
  run(`for(const id of Object.keys(TACTICIANS))for(const manual of [true,false]){
    const m={stage:3,order:{id,charges:1,manual}};
    const e=new CombatEngine([{heroId:'Garen',star:2,items:[],x:3,y:4},{heroId:'Ashe',star:2,items:[],x:3,y:7}],[{heroId:'Leona',star:2,items:[],x:3,y:3},{heroId:'Lux',star:2,items:[],x:3,y:0}],{mods:[m,m]});
    for(let i=0;i<40;i++)e.step();
    if(manual){if(!Orders.cast(e,0,{x:3,y:3}))throw Error('cast '+id);if(Orders.cast(e,0,{x:3,y:3}))throw Error('double cast '+id);}
    e.run(); if(!e.result)throw Error('no result '+id);
    if(e.orders[1].charges!==0&&e.time>16)throw Error('bot order unused '+id);
    for(const u of e.units)if(!Number.isFinite(u.hp)||!Number.isFinite(u.damage))throw Error('NaN '+id);
  }`);
});
test('rhapsody: every augment can be picked and fought with', () => {
  const { run } = setup();
  run(`for(const id of Object.keys(AUGMENTS)){
    fresh();choose();Game.chooseCarousel(G.carousel.findIndex(c=>!c.taken));choose();
    G.choice={kind:'augment',tier:AUGMENTS[id].tier,options:[id],rerolls:0};if(!Modes.pickAugment(0))throw Error('pick '+id);poolCheck();
    Game.startBattle();Game.engine.run();Game.finishBattle();if(!Number.isFinite(G.gold)||!Number.isFinite(G.hp))throw Error('state '+id);
  }`);
});
test('rhapsody: crests add to the trait count and ley lines boost the unit standing on them', () => {
  const { run } = setup();
  run(`fresh();G.augments=['crest_j7'];G.board={'3,4':Game.unit('Garen'),'2,4':Game.unit('Darius'),'4,4':Game.unit('Poppy')};
    if(Game.traits().j7!==4)throw Error('crest count '+Game.traits().j7);
    const plain=new CombatEngine([{heroId:'Garen',star:1,items:[],x:3,y:4}],[],{mods:[{},{}]}).units[0].maxHp;
    const earth=new CombatEngine([{heroId:'Garen',star:1,items:[],x:3,y:4}],[],{mods:[{ley:{'3,4':'earth'},leyPower:1},{}]}).units[0].maxHp;
    if(Math.abs(earth-plain*1.25)>1)throw Error('ley '+earth+' '+plain);`);
});
test('rhapsody: saves keep open choices, and the clock-out picks everything', () => {
  const { run } = setup();
  run(`fresh();choose();Game.chooseCarousel(G.carousel.findIndex(c=>!c.taken));G.round=4;G.preparedRound=null;Game.prepare();if(!G.choice)throw Error('no augment at 2-1');
    const kind=G.choice.kind;Game.save();Game.load();if(G.choice?.kind!==kind)throw Error('choice lost');Modes.autoResolve();if(G.choice)throw Error('unresolved');`);
});
module.exports = { setup };
