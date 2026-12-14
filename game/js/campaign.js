'use strict';
/* campaign.js — the four-mission campaign: maps, objectives, deployments.
   Terrain glyphs: . meadow  F pine forest  H high ground  ~ sky-void (impassable)
   = bridge  S shrine  C crate (destructible)  R rock  * beacon  , flower meadow
   : stone plaza  w shallow water                                            */

const MISSIONS = [
  {
    id: 'beacon-hill', name: '1 · Beacon Hill', objectiveType: 'rout',
    objective: 'Objective: Rout the Umbral Corsairs',
    brief: 'Corsairs are raiding the beacon meadow. Drive every raider off the island!',
    parRounds: 6,
    map: [
      '..F,,..~~....',
      '.F...HH~~.F..',
      ',,..HHHH==..F',
      '..F.HS...C...',
      '....,,..F..C.',
      '.C..,F....,..',
      '..,,...HH..F.',
      '.F...CHHH....',
      '....,,..F..,C',
    ],
    heroes: [['knight',1,4],['archer',1,2],['mage',2,6],['healer',1,6],['lancer',2,3],['alchemist',1,7]],
    enemies: [['raider',10,3],['raider',9,5],['crossbow',11,2],['hexer',10,6],['skitter',8,4],['crossbow',11,7],['raider',9,1]],
  },
  {
    id: 'seize-beacon', name: '2 · Seize the Aurora Beacon', objectiveType: 'seize',
    objective: 'Objective: Seize the Beacon (stand on it) — or rout them all',
    brief: 'Light the aurora beacon on the far plaza before the corsairs douse it. Hold the glowing tile!',
    parRounds: 7,
    map: [
      '..F..~~...F..',
      '.,...~~..H...',
      '..HH.==.HHH..',
      '.FHH....::*.F',
      '....C.::S::..',
      ',.F...::::.C.',
      '..,,.~~..F...',
      '.C...~~....F.',
      '....F~~..,,..',
    ],
    heroes: [['knight',1,4],['archer',1,2],['mage',2,6],['healer',1,6],['lancer',2,3],['alchemist',1,7]],
    enemies: [['warden',9,4],['raider',8,2],['raider',8,6],['crossbow',11,1],['hexer',10,7],['skitter',7,4],['crossbow',11,7]],
  },
  {
    id: 'escort-cart', name: '3 · Escort the Dawn Cart', objectiveType: 'escort',
    objective: 'Objective: Protect Mira the Healer — rout the ambush',
    brief: 'An ambush on the bridge road! If Mira falls, the dawn cart is lost. Keep her alive and rout them.',
    parRounds: 7,
    map: [
      '.F..,~~....F.',
      '...F.~~.HH...',
      ',,..H==HH..C.',
      '..C.....F....',
      '.::ww==ww::..',
      '..C.....F....',
      ',,..H==HH..C.',
      '...F.~~.HH...',
      '.F..,~~....F.',
    ],
    heroes: [['knight',2,4],['archer',1,2],['mage',1,6],['healer',1,4],['lancer',2,3],['alchemist',1,7]],
    enemies: [['skitter',6,1],['skitter',6,7],['raider',10,3],['raider',10,5],['hexer',11,4],['crossbow',9,1],['brute',9,4]],
  },
  {
    id: 'veskar', name: '4 · Captain Veskar', objectiveType: 'boss',
    objective: 'Objective: Defeat CAPTAIN VESKAR — dodge the red telegraph!',
    brief: 'Veskar himself holds the sky-dock. His cannon volley paints red tiles a round ahead — move off them!',
    parRounds: 8,
    map: [
      '..F..::::..F.',
      '.,...:HH:....',
      '..HH.::::.C..',
      '.F...C..C...F',
      '....,,SS,,...',
      '.C..,F....C..',
      '..,,...HH....',
      '.F...CHHH..F.',
      '....,,..F....',
    ],
    heroes: [['knight',1,4],['archer',1,2],['mage',2,6],['healer',1,6],['lancer',2,3],['alchemist',1,7]],
    enemies: [['boss',9,3],['warden',8,6],['hexer',11,1],['crossbow',11,7],['raider',8,1],['raider',8,7]],
  },
];

const DIFFICULTIES = {
  story:  { label: 'Story',  enemyHp: 0.8, enemyAtk: -2 },
  normal: { label: 'Normal', enemyHp: 1.0, enemyAtk: 0 },
  legend: { label: 'Legend', enemyHp: 1.25, enemyAtk: 2 },
};

function missionById(id) { return MISSIONS.find(m => m.id === id) || MISSIONS[0]; }
function campaignProgress(cleared) {
  return MISSIONS.filter(m => cleared[m.id]).length + '/' + MISSIONS.length + ' missions cleared';
}
