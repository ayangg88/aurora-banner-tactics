'use strict';
/* units.js — every hero class and enemy type: stats, silhouettes, colours, abilities.
   One clear job: the roster data. Board/combat/render read it, never redefine it. */

// Ability kinds understood by combat.js: strike, area, heal, shield, dash, debuff, buff.
const ABILITIES = {
  shieldSlam:  { name: 'Shield Slam',  icon: '\u{1F6E1}', kind: 'strike', power: 5, range: 1, cooldown: 2,
                 desc: 'Heavy blow; shoves the target back and Slows it.' },
  bannerGuard: { name: 'Banner Guard', icon: '\u2691', kind: 'shield', power: 8, range: 2, cooldown: 3,
                 desc: 'Raise the banner: an ally gains an 8-point shield.' },
  skyVolley:   { name: 'Sky Volley',   icon: '\u{1F3F9}', kind: 'area', power: 6, range: 4, radius: 1, cooldown: 3,
                 desc: 'Rain arrows on a 3x3 patch of sky-island.' },
  pinningShot: { name: 'Pinning Shot', icon: '\u{1F3AF}', kind: 'strike', power: 4, range: 4, cooldown: 2,
                 desc: 'A precise shot that Slows the target.' },
  auroraNova:  { name: 'Aurora Nova',  icon: '\u2728', kind: 'area', power: 8, range: 3, radius: 1, cooldown: 3,
                 desc: 'Violet aurora burst; Burns everyone caught inside.' },
  frostLance:  { name: 'Frost Lance',  icon: '\u2744', kind: 'strike', power: 6, range: 3, cooldown: 2,
                 desc: 'Ice spear that Freezes the target in place.' },
  mendLight:   { name: 'Mend Light',   icon: '\u{1F49A}', kind: 'heal', power: 12, range: 3, cooldown: 1,
                 desc: 'Restore 12 HP to an ally and cleanse poison.' },
  dawnHaste:   { name: 'Dawn Haste',   icon: '\u{1F305}', kind: 'buff', power: 0, range: 3, cooldown: 3,
                 desc: 'An ally acts sooner: +Haste, +1 move this round.' },
  cometCharge: { name: 'Comet Charge', icon: '\u2604', kind: 'dash', power: 7, range: 4, cooldown: 3,
                 desc: 'Charge in a straight line and strike at the end.' },
  lanceSweep:  { name: 'Lance Sweep',  icon: '\u{1F300}', kind: 'area', power: 5, range: 1, radius: 1, cooldown: 2,
                 desc: 'Sweep the lance through every adjacent foe.' },
  emberFlask:  { name: 'Ember Flask',  icon: '\u{1F9EA}', kind: 'area', power: 5, range: 3, radius: 1, cooldown: 2,
                 desc: 'Shattering flask: fire damage and Burn.' },
  tonicMist:   { name: 'Tonic Mist',   icon: '\u{1F32B}', kind: 'heal', power: 7, range: 2, radius: 1, cooldown: 3,
                 desc: 'Healing mist over a 3x3 patch of allies.' },
};

// Six hero classes, each with a silhouette the renderer draws differently:
// knight = shield+plume, archer = bow, mage = pointed hat+staff,
// healer = wings, lancer = long spear, alchemist = flask+backpack.
const HERO_CLASSES = {
  knight:    { title: 'Banner Knight', icon: '\u265E', shape: 'knight', color: '#2563eb', trim: '#ffd94d',
               hp: 34, atk: 9, def: 5, move: 4, range: 1, speed: 6, hit: 90,
               abilities: ['shieldSlam', 'bannerGuard'] },
  archer:    { title: 'Sky Archer', icon: '\u265C', shape: 'archer', color: '#0b9a55', trim: '#ffe27a',
               hp: 24, atk: 8, def: 2, move: 5, range: 4, speed: 9, hit: 88,
               abilities: ['skyVolley', 'pinningShot'] },
  mage:      { title: 'Aurora Mage', icon: '\u265D', shape: 'mage', color: '#7c3aed', trim: '#7fe7dc',
               hp: 22, atk: 11, def: 1, move: 4, range: 3, speed: 7, hit: 86,
               abilities: ['auroraNova', 'frostLance'] },
  healer:    { title: 'Dawn Healer', icon: '\u265F', shape: 'healer', color: '#f59e0b', trim: '#ffffff',
               hp: 25, atk: 6, def: 2, move: 5, range: 2, speed: 8, hit: 90,
               abilities: ['mendLight', 'dawnHaste'] },
  lancer:    { title: 'Comet Lancer', icon: '\u265A', shape: 'lancer', color: '#e84393', trim: '#ffe27a',
               hp: 28, atk: 10, def: 3, move: 6, range: 2, speed: 10, hit: 89,
               abilities: ['cometCharge', 'lanceSweep'] },
  alchemist: { title: 'Ember Alchemist', icon: '\u2697', shape: 'alchemist', color: '#ea580c', trim: '#a7f3d0',
               hp: 26, atk: 8, def: 2, move: 5, range: 3, speed: 7, hit: 87,
               abilities: ['emberFlask', 'tonicMist'] },
};

// Seven Umbral Corsair types. The boss occupies a huge 2x2 footprint.
const ENEMY_TYPES = {
  raider:   { title: 'Corsair Raider', icon: '\u2620', shape: 'raider', color: '#b91c1c', trim: '#fca5a5',
              hp: 22, atk: 8, def: 2, move: 5, range: 1, speed: 7, hit: 84 },
  crossbow: { title: 'Deck Crossbow', icon: '\u271D', shape: 'crossbow', color: '#7c2d12', trim: '#fdba74',
              hp: 18, atk: 8, def: 1, move: 4, range: 4, speed: 6, hit: 85 },
  hexer:    { title: 'Umbral Hexer', icon: '\u2623', shape: 'hexer', color: '#581c87', trim: '#d8b4fe',
              hp: 18, atk: 10, def: 1, move: 4, range: 3, speed: 6, hit: 84 },
  brute:    { title: 'Hull Brute', icon: '\u2622', shape: 'brute', color: '#374151', trim: '#f87171',
              hp: 40, atk: 12, def: 4, move: 3, range: 1, speed: 4, hit: 82 },
  skitter:  { title: 'Rigging Skitter', icon: '\u2738', shape: 'skitter', color: '#0f766e', trim: '#99f6e4',
              hp: 16, atk: 7, def: 1, move: 7, range: 1, speed: 11, hit: 88 },
  warden:   { title: 'Chain Warden', icon: '\u26D3', shape: 'warden', color: '#1e3a8a', trim: '#93c5fd',
              hp: 30, atk: 9, def: 5, move: 4, range: 2, speed: 5, hit: 85 },
  boss:     { title: 'CAPTAIN VESKAR', icon: '\u2620', shape: 'boss', color: '#450a0a', trim: '#ffd94d',
              hp: 86, atk: 14, def: 5, move: 3, range: 2, speed: 6, hit: 88, size: 2 },
};

const HERO_NAMES = { knight: 'Bryn', archer: 'Sora', mage: 'Vela', healer: 'Mira', lancer: 'Kaito', alchemist: 'Pippa' };
// Roster balance note: heroes win by combining (freeze/flank/haste/shield),
// corsairs win by numbers and focus fire — raw stats alone favour neither side.

let unitSerial = 0;
function makeUnit(kind, x, y, team) {
  const base = team === 'hero' ? HERO_CLASSES[kind] : ENEMY_TYPES[kind];
  unitSerial += 1;
  return {
    id: 'u' + unitSerial, kind, team, x, y,
    name: team === 'hero' ? HERO_NAMES[kind] : base.title,
    title: base.title, icon: base.icon, shape: base.shape,
    color: base.color, trim: base.trim, size: base.size || 1,
    maxHp: base.hp, hp: base.hp, atk: base.atk, def: base.def,
    move: base.move, range: base.range, speed: base.speed, hit: base.hit,
    abilities: (base.abilities || []).slice(),
    cooldowns: {}, statuses: {}, ap: 2, alive: true, overwatch: false,
    movedFrom: null, actedThisTurn: false,
  };
}
function unitFootprint(unit) {
  const tiles = [];
  for (let dy = 0; dy < unit.size; dy++) for (let dx = 0; dx < unit.size; dx++)
    tiles.push({ x: unit.x + dx, y: unit.y + dy });
  return tiles;
}
function unitOccupies(unit, x, y) {
  return unit.alive && x >= unit.x && x < unit.x + unit.size && y >= unit.y && y < unit.y + unit.size;
}
function distanceBetween(a, b) {
  // Manhattan distance between nearest footprint tiles (boss is 2x2).
  let best = 99;
  for (const ta of unitFootprint(a)) for (const tb of unitFootprint(b))
    best = Math.min(best, Math.abs(ta.x - tb.x) + Math.abs(ta.y - tb.y));
  return best;
}
