'use strict';
/* board.js — terrain definitions, the tile grid, BFS movement with terrain costs,
   line-of-sight and range shapes. Pure rules: no drawing, no DOM. */

const TERRAIN = {
  '.': { name: 'Meadow',       cost: 1, cover: 0,  color: '#7ed957', edge: '#57b93c' },
  ',': { name: 'Flower Meadow',cost: 1, cover: 0,  color: '#a8e063', edge: '#7cc24a' },
  'F': { name: 'Pine Forest',  cost: 2, cover: 25, color: '#3fae5a', edge: '#2b7f40' },
  'H': { name: 'High Ground',  cost: 2, cover: 10, color: '#f2c14e', edge: '#c99327', high: true },
  '~': { name: 'Sky-Void',     cost: 99, cover: 0, color: '#38b6e8', edge: '#1d8fc4', impassable: true },
  '=': { name: 'Bridge',       cost: 1, cover: 0,  color: '#c98a4b', edge: '#9a652f' },
  'S': { name: 'Shrine',       cost: 1, cover: 10, color: '#ffe9a8', edge: '#e0b84f', heal: 4 },
  'C': { name: 'Crate',        cost: 99, cover: 30, color: '#d9a05b', edge: '#a8743a', crate: true, hp: 8 },
  'R': { name: 'Rock',         cost: 99, cover: 30, color: '#9aa7bd', edge: '#6b7a94', impassable: true },
  '*': { name: 'Aurora Beacon',cost: 1, cover: 10, color: '#c4b5fd', edge: '#8b5cf6', beacon: true },
  ':': { name: 'Stone Plaza',  cost: 1, cover: 0,  color: '#e8dcc0', edge: '#c4b28a' },
  'w': { name: 'Shallows',     cost: 2, cover: 0,  color: '#7dd3fc', edge: '#38a8d8' },
};

function buildBoard(mission) {
  const rows = mission.map;
  const height = rows.length, width = rows[0].length;
  const tiles = [];
  for (let y = 0; y < height; y++) {
    const row = [];
    for (let x = 0; x < width; x++) {
      const glyph = rows[y][x] || '.';
      row.push({ x, y, glyph, terrain: TERRAIN[glyph] || TERRAIN['.'],
                 crateHp: glyph === 'C' ? TERRAIN.C.hp : 0,
                 seed: (x * 73856093 ^ y * 19349663) >>> 0 });
    }
    tiles.push(row);
  }
  return { width, height, tiles };
}
function tileAt(board, x, y) {
  if (x < 0 || y < 0 || x >= board.width || y >= board.height) return null;
  return board.tiles[y][x];
}
function isPassable(board, x, y) {
  const t = tileAt(board, x, y);
  if (!t) return false;
  if (t.glyph === 'C') return t.crateHp <= 0;
  return !t.terrain.impassable;
}
function coverAt(board, x, y) {
  const t = tileAt(board, x, y);
  if (!t) return 0;
  if (t.glyph === 'C' && t.crateHp <= 0) return 0;
  return t.terrain.cover;
}
function isHighGround(board, x, y) {
  const t = tileAt(board, x, y);
  return !!(t && t.terrain.high);
}
function terrainSummary(board, x, y) {
  const t = tileAt(board, x, y);
  if (!t) return '';
  const parts = [t.terrain.name];
  if (t.terrain.cover) parts.push('cover -' + t.terrain.cover + '%');
  if (t.terrain.heal) parts.push('heals ' + t.terrain.heal);
  if (t.terrain.cost > 1 && t.terrain.cost < 99) parts.push('move cost ' + t.terrain.cost);
  return parts.join(' · ');
}

// Dijkstra over terrain costs. Allies can be passed through, enemies block.
// Returns Map "x,y" -> {cost, prev} for every tile the unit can END on.
function reachableTiles(board, units, unit, movePoints) {
  const key = (x, y) => x + ',' + y;
  const occupied = new Map();
  for (const u of units) if (u.alive && u !== unit)
    for (const t of unitFootprint(u)) occupied.set(key(t.x, t.y), u);
  const dist = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!isPassable(board, nx, ny)) continue;
      const blocker = occupied.get(key(nx, ny));
      if (blocker && blocker.team !== unit.team) continue;
      const step = tileAt(board, nx, ny).terrain.cost;
      const total = cur.cost + step;
      if (total > movePoints) continue;
      const old = dist.get(key(nx, ny));
      if (!old || total < old.cost) {
        dist.set(key(nx, ny), { x: nx, y: ny, cost: total, prev: key(cur.x, cur.y) });
        queue.push({ x: nx, y: ny, cost: total });
      }
    }
  }
  // Cannot end on an occupied tile (except own start).
  for (const [k, v] of [...dist]) {
    if (occupied.has(k)) dist.delete(k);
    else if (v.cost === 0) dist.delete(k);
  }
  return dist;
}
function pathTo(reachable, startX, startY, endX, endY) {
  const key = (x, y) => x + ',' + y;
  if (!reachable.has(key(endX, endY))) return null;
  const path = [];
  let k = key(endX, endY);
  while (k && k !== key(startX, startY)) {
    const node = reachable.get(k);
    if (!node) break;
    path.unshift({ x: node.x, y: node.y });
    k = node.prev;
  }
  path.unshift({ x: startX, y: startY });
  return path;
}
// Tiles within Manhattan range of any footprint tile (attack/ability overlay).
function tilesInRange(board, unit, range) {
  const out = new Set();
  for (const t of unitFootprint(unit))
    for (let dy = -range; dy <= range; dy++)
      for (let dx = -range; dx <= range; dx++) {
        if (Math.abs(dx) + Math.abs(dy) > range || (dx === 0 && dy === 0)) continue;
        const x = t.x + dx, y = t.y + dy;
        if (tileAt(board, x, y)) out.add(x + ',' + y);
      }
  return out;
}
function areaTiles(board, cx, cy, radius) {
  const out = [];
  for (let y = cy - radius; y <= cy + radius; y++)
    for (let x = cx - radius; x <= cx + radius; x++)
      if (tileAt(board, x, y)) out.push({ x, y });
  return out;
}
function hasLineOfSight(board, x0, y0, x1, y1) {
  // Forest and intact crates block shots; sample along the line.
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / steps);
    const y = Math.round(y0 + (y1 - y0) * i / steps);
    if ((x === x0 && y === y0) || (x === x1 && y === y1)) continue;
    const t = tileAt(board, x, y);
    if (t && (t.glyph === 'F' || (t.glyph === 'C' && t.crateHp > 0))) return false;
  }
  return true;
}
