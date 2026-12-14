'use strict';
/* enemy-ai.js — Umbral Corsair brains: cover-seeking movement, target priority
   (finish the wounded, hunt the healer), and Captain Veskar's telegraphed volley. */

function pickEnemyTarget(state, enemy, fromX, fromY) {
  const ghost = Object.assign({}, enemy, { x: fromX, y: fromY });
  let best = null, bestScore = -Infinity;
  for (const hero of state.units) {
    if (!hero.alive || hero.team !== 'hero') continue;
    const dist = distanceBetween(ghost, hero);
    if (dist > enemy.range) continue;
    if (enemy.range > 1 && !hasLineOfSight(state.board, fromX, fromY, hero.x, hero.y)) continue;
    const fc = forecastAttack(state.board, state.units, ghost, hero, 0);
    let score = expectedDamage(fc);
    if (fc.lethal) score += 40;                    // finish the wounded
    if (hero.kind === 'healer') score += 9;        // hunt the healer
    if (hero.kind === 'mage') score += 5;          // squishy damage dealer
    score -= hero.hp * 0.25;
    if (score > bestScore) { bestScore = score; best = hero; }
  }
  return best;
}

function scoreEnemyDestination(state, enemy, x, y) {
  let score = coverAt(state.board, x, y) * 0.35;            // seek cover
  if (isHighGround(state.board, x, y)) score += 6;          // take the hill
  const target = pickEnemyTarget(state, enemy, x, y);
  if (target) score += 60;                                  // can attack from here
  // Prefer closing on the nearest hero, but ranged units keep their distance.
  let nearest = 99;
  for (const hero of state.units)
    if (hero.alive && hero.team === 'hero')
      nearest = Math.min(nearest, Math.abs(x - hero.x) + Math.abs(y - hero.y));
  if (enemy.range > 1) score -= Math.abs(nearest - enemy.range) * 3;
  else score -= nearest * 2.2;
  // Standing in the boss telegraph is death, even for corsairs.
  if (state.telegraph.some(t => t.x === x && t.y === y)) score -= 50;
  return score;
}

function planEnemyTurn(state, enemy) {
  // Returns a list of steps main.js animates: move, then attack.
  const steps = [];
  let target = pickEnemyTarget(state, enemy, enemy.x, enemy.y);
  if (!target) {
    const reachable = reachableTiles(state.board, state.units, enemy, movePointsFor(enemy));
    let bestTile = null, bestScore = -Infinity;
    for (const tile of reachable.values()) {
      if (enemy.size > 1) continue; // the 2x2 boss holds its dock and volleys
      const score = scoreEnemyDestination(state, enemy, tile.x, tile.y);
      if (score > bestScore) { bestScore = score; bestTile = tile; }
    }
    if (bestTile) {
      steps.push({ type: 'move', unit: enemy, toX: bestTile.x, toY: bestTile.y,
                   path: pathTo(reachable, enemy.x, enemy.y, bestTile.x, bestTile.y) });
      target = pickEnemyTarget(state, enemy, bestTile.x, bestTile.y);
    }
  }
  if (target) steps.push({ type: 'attack', unit: enemy, target });
  else if (enemy.kind === 'hexer') steps.push({ type: 'hex', unit: enemy });
  return steps;
}

function bossTelegraphTiles(state, boss) {
  // Veskar paints a cross + centre on the densest hero cluster; it fires next round.
  let best = null, bestCount = -1;
  for (const hero of state.units) {
    if (!hero.alive || hero.team !== 'hero') continue;
    const tiles = [{x:hero.x,y:hero.y},{x:hero.x+1,y:hero.y},{x:hero.x-1,y:hero.y},
                   {x:hero.x,y:hero.y+1},{x:hero.x,y:hero.y-1}];
    const count = tiles.filter(t => state.units.some(u =>
      u.alive && u.team === 'hero' && unitOccupies(u, t.x, t.y))).length;
    if (count > bestCount) { bestCount = count; best = tiles; }
  }
  return (best || []).filter(t => tileAt(state.board, t.x, t.y));
}
function fireBossTelegraph(state) {
  if (!state.telegraph.length) return;
  logEvent(state, '\u{1F4A3} Veskar\'s cannon volley crashes down!', 'bad');
  sfx('boom'); shakeScreen(state, 10);
  for (const t of state.telegraph) burstParticlesAt(state, t.x, t.y, '#ff7a3c', 14);
  for (const unit of state.units) {
    if (!unit.alive) continue;
    const hit = state.telegraph.some(t => unitOccupies(unit, t.x, t.y));
    if (hit) applyDamage(state, unit, unit.team === 'hero' ? 11 : 6, "Veskar's volley");
  }
  state.telegraph = [];
}
