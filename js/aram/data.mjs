// 海克斯大乱斗 · 数据表：英雄定位与技能、海克斯强化、商店装备。
// 数值为本地设计的简化版本，并非官方数据。

export const CLASSES = {
  marksman: { name: "射手", hp: 600, hpG: 92, ad: 60, adG: 3.2, as: 0.68, asG: 0.028, armor: 26, armorG: 4, mr: 30, mrG: 1.3, ms: 3.3 },
  mage: { name: "法师", hp: 580, hpG: 92, ad: 52, adG: 2.8, as: 0.63, asG: 0.015, armor: 22, armorG: 4, mr: 30, mrG: 1.3, ms: 3.3 },
  assassin: { name: "刺客", hp: 640, hpG: 100, ad: 64, adG: 3.6, as: 0.68, asG: 0.028, armor: 30, armorG: 4.2, mr: 32, mrG: 1.6, ms: 3.5 },
  fighter: { name: "战士", hp: 690, hpG: 110, ad: 64, adG: 3.5, as: 0.66, asG: 0.025, armor: 34, armorG: 4.5, mr: 32, mrG: 1.8, ms: 3.4 },
  tank: { name: "坦克", hp: 740, hpG: 122, ad: 58, adG: 3.1, as: 0.62, asG: 0.02, armor: 40, armorG: 5, mr: 34, mrG: 2.1, ms: 3.35 },
  support: { name: "辅助", hp: 570, hpG: 90, ad: 48, adG: 2.6, as: 0.62, asG: 0.015, armor: 24, armorG: 4, mr: 30, mrG: 1.3, ms: 3.3 },
};

// 攻击距离：沿用棋子数据里的射程档位。
export const RANGE_BY_TIER = { 1: 1.9, 2: 3.8, 3: 5.4, 4: 6 };

const stun = (s) => ({ stun: s });
const slow = (p, d = 1.5) => ({ slow: [p, d] });

// [技能名, 模板, 参数]。模板说明见 sim.mjs 的 cast()。
const K = (cls, scale, q, w, e, r) => ({ cls, scale, kit: [q, w, e, r] });
export const KITS = {
  Vayne: K("marksman", "ad", ["闪避突袭", "blink", { range: 3.6, emp: 0.9, cd: 4 }], ["圣银弩箭", "buff", { as: 0.5, dur: 4 }], ["恶魔审判", "target", { range: 6, cc: stun(1.2) }], ["终极时刻", "steroid", { ad: 0.35, ms: 0.25, dur: 10 }]),
  Garen: K("fighter", "ad", ["致命打击", "empower", { m: 1.1, cc: slow(0.4, 1.5), cd: 7 }], ["勇气", "buff", { dr: 0.4, dur: 4 }], ["审判", "spin", { m: 2.2, radius: 3, dur: 3 }], ["德玛西亚正义", "execute", { range: 4.5, type: "true" }]),
  Mordekaiser: K("fighter", "ap", ["破灭之锤", "aoe", { range: 3.5, radius: 2.2, delay: 0.5, m: 1.3 }], ["不坏之身", "shield", { m: 1.6, dur: 4 }], ["死亡之握", "pierce", { range: 7, cc: slow(0.5, 1.2) }], ["轮回绝境", "steroid", { ad: 0.25, dr: 0.2, vamp: 0.15, dur: 9 }]),
  Fiora: K("fighter", "ad", ["破空斩", "dash", { range: 4, radius: 1.8, cd: 5 }], ["劳伦特心眼刀", "pierce", { range: 6.5, cc: slow(0.5, 1.5) }], ["夺命连刺", "buff", { as: 0.6, dur: 4 }], ["无双挑战", "steroid", { ad: 0.3, vamp: 0.25, ms: 0.2, dur: 8 }]),
  Nidalee: K("mage", "ap", ["标枪投掷", "line", { range: 13, m: 1.6, speed: 20 }], ["丛林伏击", "aoe", { range: 8, radius: 2, delay: 0.7, cc: slow(0.3, 2) }], ["野性奔腾", "heal", { m: 1.3 }], ["美洲狮形态", "steroid", { ms: 0.3, as: 0.4, ad: 0.25, dur: 10 }]),
  Kassadin: K("assassin", "ap", ["虚无法球", "target", { range: 6.5, shield: 0.8 }], ["虚空之刃", "empower", { m: 1.1 }], ["能量脉冲", "cone", { range: 6, cc: slow(0.5, 1.5) }], ["虚空行走", "blink", { range: 5.5, m: 0.45, cd: 9 }]),
  Tristana: K("marksman", "ad", ["急速射击", "buff", { as: 0.7, dur: 5 }], ["火箭跳跃", "dash", { range: 7.5, radius: 2.6, cc: slow(0.6, 1.5) }], ["爆炸火花", "target", { range: 6.5, m: 1.4 }], ["毁灭射击", "target", { range: 6.5, cc: stun(1) }]),
  Darius: K("fighter", "ad", ["大杀四方", "nova", { radius: 3.6, m: 1.3, healSelf: 0.12 }], ["致残打击", "empower", { m: 1, cc: slow(0.6, 1.5) }], ["无情铁手", "cone", { range: 5, pull: true, cc: stun(0.4) }], ["诺克萨斯断头台", "execute", { range: 4.5, type: "true", dashTo: true }]),
  Khazix: K("assassin", "ad", ["品尝恐惧", "target", { range: 3.2, m: 1.5, cd: 4 }], ["虚空突刺", "line", { range: 9, cc: slow(0.4, 2), healSelf: 0.08 }], ["跃击", "dash", { range: 7, radius: 2.4 }], ["虚空来袭", "steroid", { ms: 0.4, ad: 0.3, dur: 7 }]),
  Graves: K("marksman", "ad", ["穷途末路", "pierce", { range: 8.5, m: 1.2 }], ["烟雾弹", "aoe", { range: 8, radius: 2.6, delay: 0.3, cc: slow(0.5, 2) }], ["快速拔枪", "blink", { range: 4, as: 0.4, dur: 4 }], ["终极爆弹", "line", { range: 11, radius: 1, splash: 3.5 }]),
  Elise: K("mage", "ap", ["神经毒素", "target", { range: 6, m: 1.3 }], ["自爆蜘蛛", "line", { range: 9, splash: 2.5 }], ["结茧", "line", { range: 10, m: 0.3, cc: stun(1.5) }], ["蜘蛛形态", "steroid", { ms: 0.25, as: 0.5, vamp: 0.15, dur: 10 }]),
  Camile: K("fighter", "ad", ["精准礼仪", "empower", { m: 1.2, type: "true" }], ["战术横扫", "cone", { range: 5.5, cc: slow(0.6, 1.5), healSelf: 0.1 }], ["钩索", "dash", { range: 8, radius: 2, cc: stun(0.8) }], ["海克斯最后通牒", "target", { range: 5, dashTo: true, cc: stun(1.5) }]),
  Nami: K("support", "ap", ["碧波之牢", "aoe", { range: 8.5, radius: 2, delay: 0.8, cc: stun(1.5) }], ["冲击之潮", "heal", { m: 1.2 }], ["唤潮者的祝福", "buff", { ad: 0.25, as: 0.25, dur: 6, allies: 7 }], ["怒涛之啸", "pierce", { range: 22, radius: 2.4, speed: 9, heroOnly: true, cc: stun(1.3) }]),
  Varus: K("marksman", "ad", ["穿刺之箭", "pierce", { range: 13, m: 1.4, speed: 24 }], ["枯萎箭袋", "buff", { as: 0.5, dur: 5 }], ["恶灵箭雨", "aoe", { range: 9, radius: 2.8, delay: 0.5, cc: slow(0.4, 2.5) }], ["腐败链锁", "line", { range: 10, m: 0.8, cc: stun(1.8) }]),
  Ahri: K("mage", "ap", ["欺诈宝珠", "pierce", { range: 9, m: 1.3 }], ["妖异狐火", "nova", { radius: 5.5, m: 0.9, heroFirst: 3 }], ["魅惑妖术", "line", { range: 9.5, m: 0.7, cc: stun(1.4) }], ["灵魄突袭", "blink", { range: 5, m: 0.4, cd: 18 }]),
  Lulu: K("support", "ap", ["闪耀长枪", "pierce", { range: 9, cc: slow(0.6, 1.5) }], ["奇思妙想", "target", { range: 6.5, m: 0.3, cc: stun(1.4) }], ["帮忙，皮克斯！", "shield", { m: 1.3, dur: 4, allies: 7 }], ["狂野生长", "steroid", { hp: 0.3, dr: 0.15, dur: 7, knock: 3 }]),
  Zed: K("assassin", "ad", ["影奥义！诸刃", "pierce", { range: 9, m: 1.2 }], ["影奥义！分身", "blink", { range: 6.5 }], ["影奥义！鬼斩", "nova", { radius: 3, cc: slow(0.4, 1.5) }], ["禁奥义！瞬狱影杀阵", "execute", { range: 6.5, dashTo: true }]),
  Lissandra: K("mage", "ap", ["寒冰碎片", "pierce", { range: 8, cc: slow(0.3, 1.5) }], ["冰霜之环", "nova", { radius: 4, cc: stun(1.1) }], ["冰川之径", "dash", { range: 9, radius: 2 }], ["冰封陵墓", "target", { range: 5.5, cc: stun(1.5), splash: 4 }]),
  Braum: K("tank", "ad", ["寒冬之咬", "line", { range: 9, cc: slow(0.6, 2) }], ["挺身而出", "buff", { dr: 0.25, ms: 0.3, dur: 3 }], ["坚不可摧", "buff", { dr: 0.6, dur: 3 }], ["冰川裂隙", "pierce", { range: 11, radius: 1.6, heroOnly: true, cc: stun(1.3) }]),
  Shen: K("tank", "ad", ["奥义！暮刃", "empower", { m: 1.2 }], ["奥义！魂佑", "shield", { m: 1.1, dur: 3, allies: 6 }], ["奥义！影缚", "dash", { range: 6, radius: 2, cc: stun(1.1) }], ["秘奥义！慈悲度魂落", "shield", { m: 3.2, dur: 5, allies: 60, lowest: true }]),
  Pyke: K("assassin", "ad", ["透骨尖钉", "hook", { range: 9 }], ["幽潭潜行", "buff", { ms: 0.5, dur: 4 }], ["魅影浪洄", "dash", { range: 6, radius: 2, cc: stun(1) }], ["涌泉之恨", "execute", { range: 7, splash: 2.5, type: "true", dashTo: true }]),
  Blitzcrank: K("tank", "ap", ["机械飞爪", "hook", { range: 10.5 }], ["过载运转", "buff", { ms: 0.45, as: 0.4, dur: 4 }], ["能量铁拳", "empower", { m: 1, cc: stun(1) }], ["静电力场", "nova", { radius: 5, cc: stun(0.6) }]),
  TwistedFate: K("mage", "ap", ["万能牌", "cone", { range: 10, angle: 28 }], ["选牌 · 黄牌", "empower", { m: 1, cc: stun(1.4), cd: 6 }], ["卡牌骗术", "buff", { as: 0.5, dur: 6 }], ["命运", "blink", { range: 16, cd: 60 }]),
  Jayce: K("fighter", "ad", ["电能震荡", "line", { range: 11, splash: 2.4, m: 1.3 }], ["超能电荷", "buff", { as: 0.8, dur: 3 }], ["加速之门", "buff", { ms: 0.4, dur: 3, allies: 6 }], ["墨丘利之锤", "steroid", { ad: 0.25, dr: 0.15, ms: 0.15, dur: 10 }]),
  Lux: K("mage", "ap", ["光之束缚", "line", { range: 11, m: 0.8, cc: stun(1.6) }], ["曲光屏障", "shield", { m: 1.1, dur: 3, allies: 8 }], ["透光奇点", "aoe", { range: 10, radius: 3, delay: 0.5, cc: slow(0.35, 2) }], ["终极闪光", "pierce", { range: 28, radius: 1.3, speed: 90, cd: 40 }]),
  Kogmaw: K("marksman", "ad", ["腐蚀唾液", "line", { range: 10, m: 1 }], ["生化弹幕", "buff", { as: 0.5, range: 1.6, dur: 6 }], ["虚空淤泥", "pierce", { range: 11, m: 0.8, cc: slow(0.4, 2) }], ["活体大炮", "aoe", { range: 16, radius: 2.2, delay: 0.7, m: 0.45, cd: 6 }]),
  Poppy: K("tank", "ad", ["圣锤猛击", "aoe", { range: 3.5, radius: 2.2, delay: 0.35, m: 1.3, cc: slow(0.3, 1.5) }], ["坚定风采", "buff", { ms: 0.35, dr: 0.25, dur: 3 }], ["英勇冲锋", "dash", { range: 5, radius: 1.8, cc: stun(1.2) }], ["持卫的裁决", "pierce", { range: 9, radius: 1.5, heroOnly: true, cc: stun(1.2) }]),
  Aatrox: K("fighter", "ad", ["暗裔利刃", "aoe", { range: 4, radius: 2.6, delay: 0.5, m: 1.4, cc: stun(0.4), cd: 5 }], ["恶火束链", "line", { range: 8.5, cc: slow(0.4, 2) }], ["暗影冲决", "blink", { range: 3.2, ad: 0.2, dur: 4, cd: 7 }], ["大灭", "steroid", { ad: 0.35, vamp: 0.3, ms: 0.3, dur: 10 }]),
  Katarina: K("assassin", "ap", ["弹射之刃", "target", { range: 6.5, splash: 2.5 }], ["伺机待发", "nova", { radius: 3.2, ms: 0.4 }], ["瞬步", "target", { range: 7, dashTo: true, cd: 7 }], ["死亡莲华", "spin", { m: 2.4, radius: 5, dur: 2.5, heroOnly: true }]),
  Ashe: K("marksman", "ad", ["射手的专注", "buff", { as: 0.6, dur: 5 }], ["万箭齐发", "cone", { range: 10, angle: 26, cc: slow(0.4, 2) }], ["鹰击长空", "aoe", { range: 18, radius: 3, delay: 1, m: 0.5 }], ["魔法水晶箭", "global", { cc: stun(2) }]),
  Kennen: K("mage", "ap", ["奥义！千鸟", "line", { range: 10, m: 1.2 }], ["奥义！电刃", "nova", { radius: 6, m: 0.8, heroFirst: 5 }], ["奥义！雷铠", "buff", { ms: 0.6, dr: 0.2, dur: 2.5 }], ["秘奥义！万雷天牢引", "storm", { follow: true, radius: 5, dur: 3, m: 1.6, cc: stun(0.35) }]),
  Rengar: K("assassin", "ad", ["残忍无情", "empower", { m: 1.4, cd: 5 }], ["战争咆哮", "nova", { radius: 4, healSelf: 0.12 }], ["套索打击", "line", { range: 9, cc: stun(1) }], ["狩猎律动", "steroid", { ms: 0.45, ad: 0.3, dur: 8 }]),
  Morgana: K("mage", "ap", ["暗之禁锢", "line", { range: 11.5, m: 1.1, cc: stun(2) }], ["痛苦腐蚀", "storm", { range: 8, radius: 2.6, dur: 4, m: 1.5 }], ["黑暗之盾", "shield", { m: 1.5, dur: 4, allies: 7 }], ["灵魂镣铐", "nova", { radius: 5.5, cc: stun(1.5), heroOnly: true }]),
  Volibear: K("fighter", "ad", ["擂首一击", "empower", { m: 1, cc: stun(1), cd: 9 }], ["暴怒撕咬", "target", { range: 3.5, healSelf: 0.12, cd: 5 }], ["霹天雳地", "aoe", { range: 9, radius: 3, delay: 1.2, m: 1.3, cc: slow(0.4, 2) }], ["风暴使者", "dash", { range: 7, radius: 3.5, m: 0.7, cc: slow(0.5, 1.5), hp: 0.25, dur: 10 }]),
  Evelynn: K("assassin", "ap", ["憎恨之刺", "line", { range: 8, m: 1.2, cd: 4 }], ["魅惑", "target", { range: 9, m: 0.3, cc: stun(1.25) }], ["鞭笞", "target", { range: 3.2, m: 1.2, cd: 6 }], ["最终抚慰", "execute", { range: 5, cone: true }]),
  Veigar: K("mage", "ap", ["黑暗祭祀", "pierce", { range: 9.5, m: 1.2, cd: 5 }], ["黑暗物质", "aoe", { range: 9, radius: 2.4, delay: 1.2, m: 1.7 }], ["扭曲空间", "aoe", { range: 7.5, radius: 3.6, delay: 0.6, m: 0.1, cc: stun(1.7) }], ["能量爆裂", "execute", { range: 6.5 }]),
  Gangplank: K("fighter", "ad", ["枪火谈判", "target", { range: 6.5, m: 1.3, cd: 5 }], ["坏血病疗法", "heal", { m: 1.6, self: true }], ["火药桶", "aoe", { range: 7, radius: 3.2, delay: 0.6, m: 1.2, cc: slow(0.5, 2) }], ["加农炮幕", "storm", { range: 40, radius: 5.5, dur: 6, m: 1.3, cc: slow(0.3, 1) }]),
  Shyvana: K("fighter", "ap", ["龙牙突刺", "empower", { m: 1.2 }], ["烈火燎原", "spin", { m: 1.3, radius: 3, dur: 3, ms: 0.3 }], ["烈焰吐息", "line", { range: 9.5 }], ["魔龙降世", "dash", { range: 9, radius: 3, m: 0.6, hp: 0.3, ad: 0.2, dur: 12 }]),
  Vi: K("fighter", "ad", ["强能冲拳", "dash", { range: 7, radius: 2, m: 1.2, cc: stun(0.8) }], ["爆弹重拳", "buff", { as: 0.6, dur: 4 }], ["透体之劲", "empower", { m: 1.1, splash: 3, cd: 6 }], ["天霸横空烈轰", "target", { range: 8, dashTo: true, cc: stun(1.3) }]),
  Sejuani: K("tank", "ap", ["极寒突袭", "dash", { range: 6.5, radius: 2.2, cc: stun(0.6) }], ["凛冬之怒", "cone", { range: 5.5, m: 1.2, cc: slow(0.5, 1) }], ["永冻领域", "target", { range: 5.5, m: 0.7, cc: stun(1.2) }], ["极冰寒狱", "line", { range: 13, radius: 1.1, splash: 4, heroOnly: true, cc: stun(1.5) }]),
  Leona: K("tank", "ap", ["破晓之盾", "empower", { m: 0.8, cc: stun(1.1), cd: 6 }], ["日蚀", "buff", { dr: 0.35, dur: 3 }], ["天顶之刃", "dash", { range: 8.5, radius: 1.8, m: 0.7, cc: stun(0.6) }], ["日炎耀斑", "aoe", { range: 11, radius: 3.4, delay: 0.7, m: 0.7, cc: stun(1.6) }]),
  Akali: K("assassin", "ap", ["我流奥义！寒影", "cone", { range: 5.5, m: 1.2, cd: 4 }], ["我流奥义！霞阵", "buff", { ms: 0.5, dr: 0.25, dur: 3 }], ["我流奥义！隼舞", "line", { range: 8.5, m: 1.2 }], ["表里杀缭乱", "execute", { range: 7, dashTo: true, cd: 50 }]),
  Chogath: K("tank", "ap", ["破裂", "aoe", { range: 9, radius: 2.6, delay: 0.9, cc: stun(1.2) }], ["野性尖叫", "cone", { range: 6.5, cc: slow(0.5, 1.6) }], ["恐惧之刺", "empower", { m: 1.1, splash: 2.5, cc: slow(0.3, 1) }], ["盛宴", "execute", { range: 3.5, type: "true", gainHp: 80 }]),
  AurelionSol: K("mage", "ap", ["星河急涌", "line", { range: 10, radius: 1.2, splash: 3, speed: 12, cc: stun(1.1) }], ["星穹", "spin", { m: 1.6, radius: 5, dur: 3, ring: true }], ["星流横溢", "buff", { ms: 0.5, dur: 4 }], ["星弦高落", "pierce", { range: 14, radius: 2, heroOnly: true, cc: stun(1) }]),
  Brand: K("mage", "ap", ["火焰烙印", "line", { range: 10.5, cc: stun(1.2) }], ["烈焰之柱", "aoe", { range: 9, radius: 2.6, delay: 0.7, m: 1.5 }], ["烈火燃烧", "target", { range: 6.5, splash: 3.2 }], ["烈焰风暴", "storm", { range: 7.5, radius: 4, dur: 3, m: 1.7 }]),
  Draven: K("marksman", "ad", ["旋转飞斧", "empower", { m: 1.1, cd: 4 }], ["血性冲刺", "buff", { ms: 0.45, as: 0.3, dur: 3 }], ["开道利斧", "pierce", { range: 10, cc: slow(0.4, 2) }], ["冷血追命", "global", { m: 0.9, pierce: true }]),
  Kindred: K("marksman", "ad", ["乱箭之舞", "blink", { range: 3.4, as: 0.35, dur: 4, m: 0.6, cd: 5 }], ["狼灵狂热", "storm", { range: 5, radius: 4.5, dur: 6, m: 1.4 }], ["横生惧意", "target", { range: 6, cc: slow(0.5, 2) }], ["羊灵生息", "heal", { m: 3, big: true }]),
  Gnar: K("fighter", "ad", ["回旋镖投掷", "pierce", { range: 10, cc: slow(0.35, 2) }], ["亢奋", "buff", { ms: 0.4, as: 0.4, dur: 4 }], ["轻跳", "dash", { range: 5.5, radius: 2 }], ["呐啊！", "nova", { radius: 5, cc: stun(1.6), hp: 0.25, dur: 10 }]),
  Jinx: K("marksman", "ad", ["枪炮交响曲", "buff", { as: 0.7, range: 1, dur: 5 }], ["震荡电磁波", "line", { range: 14, m: 1.2, cc: slow(0.6, 2) }], ["嚼火者手雷", "aoe", { range: 9, radius: 2.4, delay: 0.9, m: 0.8, cc: stun(1.5) }], ["超究极死神飞弹", "global", { exec: true, splash: 4 }]),
  Wukong: K("fighter", "ad", ["粉碎打击", "empower", { m: 1.2, range: 1 }], ["真假猴王", "blink", { range: 3.5, ms: 0.3, dur: 2 }], ["腾云突击", "target", { range: 6.5, dashTo: true, splash: 2.5, as: 0.4, dur: 4 }], ["大闹天宫", "spin", { m: 2.4, radius: 3.6, dur: 2.5, ms: 0.2, cc: stun(0.35) }]),
  Kayle: K("marksman", "ap", ["耀焰冲击", "line", { range: 9, cc: slow(0.4, 2) }], ["神圣祝福", "heal", { m: 1.2, ms: 0.3 }], ["星火符刃", "empower", { m: 1.2, splash: 2.5 }], ["圣裁之刻", "shield", { m: 5, dur: 2.5, allies: 9, lowest: true, novaM: 1 }]),
  Karthus: K("mage", "ap", ["荒芜", "aoe", { range: 9, radius: 1.7, delay: 0.55, m: 0.75, cd: 2 }], ["痛苦之墙", "aoe", { range: 10, radius: 3.4, delay: 0.3, m: 0.1, cc: slow(0.6, 3) }], ["亵渎", "spin", { m: 1.6, radius: 4.2, dur: 4 }], ["安魂曲", "requiem", { m: 0.85 }]),
  Anivia: K("mage", "ap", ["寒冰闪耀", "line", { range: 11, speed: 11, radius: 1.1, splash: 2.6, cc: stun(1.3) }], ["寒冰屏障", "aoe", { range: 9, radius: 2.4, delay: 0.3, m: 0.2, cc: stun(0.5) }], ["霜寒刺骨", "target", { range: 6.5, m: 1.5 }], ["冰川风暴", "storm", { range: 8, radius: 4.2, dur: 5, m: 1.8, cc: slow(0.35, 1) }]),
  Yasuo: K("fighter", "ad", ["斩钢闪", "pierce", { range: 5, m: 1.1, cd: 3, speed: 40 }], ["风之障壁", "shield", { m: 1.6, dur: 3 }], ["踏前斩", "target", { range: 5, m: 0.7, dashTo: true, cd: 4 }], ["狂风绝息斩", "execute", { range: 12, dashTo: true, cc: stun(1) }]),
  Swain: K("mage", "ap", ["死亡之手", "cone", { range: 6.5, angle: 40, m: 1.2, cd: 5 }], ["帝国视界", "aoe", { range: 20, radius: 3.2, delay: 1.3, cc: slow(0.5, 2.5) }], ["永不复行", "line", { range: 9, cc: stun(1.5) }], ["恶魔升华", "storm", { follow: true, radius: 5, dur: 8, m: 2, drain: 0.3, hp: 0.2 }]),
  MissFortune: K("marksman", "ad", ["一箭双雕", "target", { range: 6.5, m: 1.3, splash: 3 }], ["大步流星", "buff", { ms: 0.35, as: 0.6, dur: 4 }], ["枪林弹雨", "storm", { range: 9, radius: 3.2, dur: 2.5, m: 0.9, cc: slow(0.5, 1) }], ["弹幕时间", "cone", { range: 13, angle: 22, m: 1.5 }]),
  Pantheon: K("fighter", "ad", ["贯星长枪", "pierce", { range: 10, m: 1.3 }], ["斗盾跃击", "target", { range: 6, dashTo: true, cc: stun(1) }], ["神佑枪阵", "buff", { dr: 0.7, dur: 2 }], ["大荒星陨", "aoe", { range: 40, radius: 5, delay: 2.2, m: 1, cc: slow(0.5, 2), jump: true }]),
  Kaisa: K("marksman", "ad", ["艾卡西亚暴雨", "nova", { radius: 6, m: 1.1, heroFirst: 2 }], ["虚空索敌", "line", { range: 20, speed: 24, m: 1.2 }], ["极限超载", "buff", { as: 0.6, ms: 0.5, dur: 4 }], ["猎手本能", "blink", { range: 12, shield: 2, cd: 70 }]),
};

export const TEMPLATE_DESC = {
  line: "朝指定方向发射弹道，命中第一个敌人",
  pierce: "朝指定方向发射穿透弹道，命中路径上所有敌人",
  cone: "对面前扇形范围内的敌人造成伤害",
  aoe: "短暂延迟后轰击指定区域",
  nova: "对身边一圈敌人造成伤害",
  spin: "持续对身边敌人造成伤害",
  dash: "向指定方向突进，落点造成范围伤害",
  blink: "瞬间位移到指定位置",
  target: "锁定离鼠标最近的敌人造成伤害",
  execute: "锁定敌人，目标已损失生命越多伤害越高",
  buff: "获得短时间属性强化",
  empower: "强化下一次普攻并重置普攻",
  shield: "获得护盾",
  heal: "治疗自己与附近友军",
  storm: "制造一片持续伤害的区域",
  global: "发射贯穿整条战线的弹道，命中第一个敌方英雄",
  hook: "钩中第一个敌人并拉到身前",
  steroid: "进入强化形态",
  requiem: "引导 3 秒后伤害全体敌方英雄",
};

// tier: 1 白银 2 黄金 3 棱彩。stats 累加到英雄属性；flags 由 sim 的钩子读取。
export const AUG_TIERS = { 1: "白银", 2: "黄金", 3: "棱彩" };
export const AUGMENTS = [
  { id: "blade", tier: 1, icon: "sword", name: "锋刃", desc: "+25 攻击力。", stats: { ad: 25 } },
  { id: "arcane", tier: 1, icon: "orb", name: "奥术涌动", desc: "+45 法术强度。", stats: { ap: 45 } },
  { id: "vigor", tier: 1, icon: "heart", name: "坚韧体魄", desc: "+350 最大生命。", stats: { hp: 350 } },
  { id: "swift", tier: 1, icon: "boot", name: "疾步", desc: "+12% 移动速度。", stats: { ms: 0.12 } },
  { id: "rapid", tier: 1, icon: "bow", name: "连射", desc: "+25% 攻击速度。", stats: { as: 0.25 } },
  { id: "haste", tier: 1, icon: "hourglass", name: "技能急速", desc: "+30 技能急速。", stats: { haste: 30 } },
  { id: "leech", tier: 1, icon: "drop", name: "吸血习性", desc: "+10% 全能吸血。", stats: { vamp: 0.1 } },
  { id: "hide", tier: 1, icon: "shield", name: "厚皮", desc: "+25 护甲与魔抗。", stats: { armor: 25, mr: 25 } },
  { id: "flashy", tier: 1, icon: "bolt", name: "闪现大师", desc: "召唤师技能冷却缩短 50%。", stats: { sumHaste: 0.5 } },
  { id: "purse", tier: 1, icon: "coin", name: "淘金", desc: "立即获得 750 金币。", gold: 750 },
  { id: "keen", tier: 1, icon: "eye", name: "锐眼", desc: "+25% 暴击率。", stats: { crit: 0.25 } },
  { id: "mend", tier: 1, icon: "leaf", name: "自愈", desc: "每秒回复 1.2% 最大生命。", stats: { regenPct: 0.012 } },

  { id: "lightning", tier: 2, icon: "bolt", name: "闪电打击", desc: "每第 3 次普攻释放连锁闪电，对目标及附近 2 名敌人造成 45 + 25% 法强 + 20% 攻击力的魔法伤害。", flags: { lightning: 1 } },
  { id: "scorch", tier: 2, icon: "flame", name: "炽焰", desc: "技能命中后灼烧敌人，3 秒内造成其 4.5% 最大生命的魔法伤害。", flags: { burn: 0.045 } },
  { id: "goliath", tier: 2, icon: "giant", name: "巨人化", desc: "体型变大，+25% 最大生命，+10% 攻击力。", stats: { hpPct: 0.25, adPct: 0.1, size: 0.3 } },
  { id: "tiny", tier: 2, icon: "boot", name: "小不点", desc: "体型变小，+20% 移动速度，+25% 攻击速度。", stats: { ms: 0.2, as: 0.25, size: -0.25 } },
  { id: "enchant", tier: 2, icon: "sword", name: "附魔之刃", desc: "普攻附带 15 + 3% 目标当前生命的魔法伤害。", flags: { onHit: 0.03 } },
  { id: "might", tier: 2, icon: "fist", name: "大力士", desc: "+15% 攻击力，造成的伤害 +8%。", stats: { adPct: 0.15, amp: 0.08 } },
  { id: "chill", tier: 2, icon: "snow", name: "冰寒", desc: "技能命中使敌人减速 30%，持续 1.5 秒。", flags: { chill: 0.3 } },
  { id: "tempo", tier: 2, icon: "bow", name: "节拍", desc: "每次普攻 +6% 攻击速度，最多 8 层，持续 4 秒。", flags: { tempo: 0.06 } },
  { id: "bulwark", tier: 2, icon: "shield", name: "护盾充能", desc: "每 12 秒获得相当于 12% 最大生命的护盾。", flags: { bulwark: 0.12 } },
  { id: "spellblade", tier: 2, icon: "orb", name: "法术连击", desc: "技能命中英雄时额外造成其 7% 最大生命的魔法伤害（每个目标 6 秒一次）。", flags: { spellblade: 0.07 } },
  { id: "reach", tier: 2, icon: "eye", name: "范围扩大", desc: "技能范围 +20%，攻击距离 +0.8。", stats: { range: 0.8, abilityRange: 0.2 } },
  { id: "reaper", tier: 2, icon: "skull", name: "夺魂", desc: "参与击杀后回复 25% 最大生命，并永久获得 6 攻击力与 10 法术强度。", flags: { reaper: 1 } },
  { id: "berserk", tier: 2, icon: "flame", name: "狂徒", desc: "生命低于 40% 时，+45% 攻击速度与 15% 全能吸血。", flags: { berserk: 1 } },
  { id: "thorns", tier: 2, icon: "thorn", name: "荆棘", desc: "+30 护甲，受到普攻时对攻击者造成 20 + 10% 护甲的魔法伤害。", stats: { armor: 30 }, flags: { thorns: 1 } },

  { id: "ultimate", tier: 3, icon: "hourglass", name: "终极刷新", desc: "终极技能冷却缩短 45%。", stats: { ultHaste: 0.45 } },
  { id: "phoenix", tier: 3, icon: "wing", name: "不死鸟", desc: "受到致命伤害时原地以 50% 生命复活（冷却 150 秒）。", flags: { phoenix: 150 } },
  { id: "jeweled", tier: 3, icon: "gem", name: "珠光护手", desc: "+25% 暴击率，技能也可以暴击。", stats: { crit: 0.25 }, flags: { spellCrit: 1 } },
  { id: "mountain", tier: 3, icon: "giant", name: "不动如山", desc: "+600 最大生命，受到的伤害 -15%。", stats: { hp: 600, dr: 0.15 } },
  { id: "barrage", tier: 3, icon: "bow", name: "火力全开", desc: "+60% 攻击速度，攻击距离 +1。", stats: { as: 0.6, range: 1 } },
  { id: "loop", tier: 3, icon: "hourglass", name: "无限循环", desc: "+75 技能急速。", stats: { haste: 75 } },
  { id: "vampire", tier: 3, icon: "drop", name: "吸血鬼", desc: "+22% 全能吸血，造成的伤害 +10%。", stats: { vamp: 0.22, amp: 0.1 } },
  { id: "verdict", tier: 3, icon: "skull", name: "裁决", desc: "对生命低于 40% 的敌人伤害 +25%；参与击杀后刷新基础技能冷却。", flags: { verdict: 0.25 } },
  { id: "tempest", tier: 3, icon: "bolt", name: "雷霆领主", desc: "每 6 秒，下一次对英雄造成伤害时召唤落雷：对 2.5 范围内的敌人造成 80 + 6% 目标最大生命的魔法伤害。", flags: { tempest: 6 } },
  { id: "echo", tier: 3, icon: "orb", name: "回响", desc: "施放 Q / W / E 后有 35% 概率立刻刷新该技能。", flags: { echo: 0.35 } },
  { id: "tycoon", tier: 3, icon: "coin", name: "财阀", desc: "立即获得 1500 金币，自然金币收入翻倍。", gold: 1500, stats: { goldMult: 1 } },
  { id: "rampage", tier: 3, icon: "fist", name: "暴走", desc: "+20% 攻击力与法术强度加成；参与击杀后 5 秒内 +35% 移动速度。", stats: { adPct: 0.2, apPct: 0.2 }, flags: { rampage: 1 } },
];
export const AUG_BY_ID = Object.fromEntries(AUGMENTS.map((a) => [a.id, a]));
export const AUG_LEVELS = [3, 7, 11, 15];

// 商店装备：图标沿用项目里的装备素材。
const I = (id, name, cost, stats, tags) => ({ id, name, cost, stats, tags, icon: `assets/official/items/${id}.png` });
export const ITEMS = [
  I("1001", "暴风之剑", 900, { ad: 22 }, "ad"),
  I("1002", "反曲之弓", 900, { as: 0.2 }, "ad"),
  I("1003", "无用大棒", 900, { ap: 40 }, "ap"),
  I("1005", "锁子甲", 800, { armor: 30 }, "tank"),
  I("1006", "负极斗篷", 800, { mr: 30 }, "tank"),
  I("1007", "巨人腰带", 900, { hp: 320 }, "tank"),
  I("2001", "无尽之刃", 3100, { ad: 65, crit: 0.3, critDmg: 0.3 }, "ad"),
  I("2037", "最后的轻语", 2800, { ad: 40, as: 0.25, crit: 0.2, pen: 0.3 }, "ad"),
  I("2009", "红霸符", 2700, { as: 0.55, amp: 0.05 }, "ad"),
  I("2045", "锐利之刃", 3000, { ad: 70, amp: 0.1 }, "ad"),
  I("2003", "海克斯科技枪刃", 2900, { ad: 35, ap: 50, vamp: 0.14 }, "ad ap"),
  I("2007", "斯特拉克的挑战护手", 2900, { hp: 420, ad: 45 }, "ad tank"),
  I("2046", "巨人捕手", 2900, { ad: 25, ap: 30, as: 0.2, amp: 0.12 }, "ad ap"),
  I("2016", "班克斯的魔法帽", 3300, { ap: 120, amp: 0.1 }, "ap"),
  I("2011", "虚空之杖", 2800, { ap: 80, as: 0.15, pen: 0.3 }, "ap"),
  I("2038", "珠光护手", 2900, { ap: 75, crit: 0.3 }, "ap"),
  I("2017", "大天使之杖", 2700, { ap: 70, haste: 25 }, "ap"),
  I("2020", "莫雷洛秘典", 2700, { ap: 65, hp: 300, haste: 10 }, "ap"),
  I("2022", "蓝霸符", 2500, { ad: 20, ap: 40, haste: 40 }, "ad ap"),
  I("2034", "狂徒铠甲", 2800, { hp: 800, regenPct: 0.01 }, "tank"),
  I("2028", "石像鬼石板甲", 2900, { hp: 250, armor: 50, mr: 50 }, "tank"),
  I("2027", "棘刺背心", 2500, { armor: 80, hp: 150 }, "tank"),
  I("2031", "巨龙之爪", 2500, { mr: 85, hp: 150 }, "tank"),
  I("2025", "振奋盔甲", 2900, { hp: 450, dr: 0.1, haste: 15 }, "tank"),
  I("2029", "日炎斗篷", 2700, { hp: 400, armor: 40, amp: 0.05 }, "tank"),
];
export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export const STAT_LABELS = {
  ad: "攻击力", ap: "法术强度", hp: "生命", armor: "护甲", mr: "魔抗", as: "攻击速度", ms: "移动速度", haste: "技能急速",
  vamp: "全能吸血", crit: "暴击率", critDmg: "暴击伤害", amp: "伤害增幅", dr: "伤害减免", pen: "护甲/魔抗穿透", regenPct: "每秒生命回复",
};
export function statText(stats) {
  return Object.entries(stats).map(([k, v]) => `+${v < 1 && v > 0 ? Math.round(v * 1000) / 10 + "%" : v} ${STAT_LABELS[k] || k}`).join(" · ");
}
