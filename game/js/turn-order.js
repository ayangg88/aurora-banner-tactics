'use strict';
/* turn-order.js — speed initiative: who acts, in what order, with 2 AP each.
   The ribbon in the UI is a direct picture of state.order + state.turnIndex. */

function buildInitiativeOrder(units) {
  return units.filter(u => u.alive)
    .sort((a, b) => effectiveSpeed(b) - effectiveSpeed(a) || (a.team === 'hero' ? -1 : 1));
}
function nextHeroInOrder(state) {
  for (let i = state.turnIndex + 1; i < state.order.length; i++)
    if (state.order[i].alive && state.order[i].team === 'hero') return state.order[i];
  return null;
}
function effectiveSpeed(unit) {
  let speed = unit.speed;
  if (unit.statuses.haste) speed += 4;
  if (unit.statuses.slow) speed -= 3;
  if (unit.statuses.freeze) speed -= 6;
  return speed;
}
function startRound(state) {
  state.round += 1;
  state.order = buildInitiativeOrder(state.units);
  state.turnIndex = -1;
  logEvent(state, '\u2014 Round ' + state.round + ' \u2014', 'gold');
}
function currentUnit(state) {
  return state.order[state.turnIndex] || null;
}
function advanceToNextUnit(state) {
  // Skip the dead; a frozen unit loses its whole activation.
  while (true) {
    state.turnIndex += 1;
    if (state.turnIndex >= state.order.length) return null;
    const unit = state.order[state.turnIndex];
    if (!unit.alive) continue;
    unit.ap = 2;
    unit.actedThisTurn = false;
    unit.movedFrom = null;
    tickStatusesAtTurnStart(state, unit);
    if (!unit.alive) continue;
    if (unit.statuses.freeze) {
      logEvent(state, '\u2744 ' + unit.name + ' is frozen and loses the turn!', 'bad');
      spawnFloater(state, unit, '\u2744 FROZEN', '#38bdf8');
      continue;
    }
    for (const id of Object.keys(unit.cooldowns))
      if (unit.cooldowns[id] > 0) unit.cooldowns[id] -= 1;
    return unit;
  }
}
function movePointsFor(unit) {
  let points = unit.move;
  if (unit.statuses.haste) points += 1;
  if (unit.statuses.slow) points = Math.max(2, points - 2);
  return points;
}
function spendActionPoint(state, unit) {
  unit.ap = Math.max(0, unit.ap - 1);
  unit.actedThisTurn = true;
}
function undoMove(state, unit) {
  if (!unit.movedFrom || unit.ap < 1) return false;
  unit.x = unit.movedFrom.x; unit.y = unit.movedFrom.y;
  unit.movedFrom = null;
  unit.ap = Math.min(2, unit.ap + 1);
  logEvent(state, '\u21A9 ' + unit.name + ' steps back (move undone).', '');
  sfx('undo');
  return true;
}
function checkVictory(state) {
  const heroesAlive = state.units.some(u => u.alive && u.team === 'hero');
  const enemiesAlive = state.units.some(u => u.alive && u.team === 'enemy');
  const boss = state.units.find(u => u.kind === 'boss');
  const healer = state.units.find(u => u.kind === 'healer');
  if (!heroesAlive) return 'defeat';
  if (state.mission.objectiveType === 'escort' && healer && !healer.alive) return 'defeat';
  if (state.mission.objectiveType === 'boss' && boss && !boss.alive) return 'victory';
  if (!enemiesAlive) return 'victory';
  if (state.mission.objectiveType === 'seize') {
    const onBeacon = state.units.some(u => u.alive && u.team === 'hero' &&
      tileAt(state.board, u.x, u.y) && tileAt(state.board, u.x, u.y).terrain.beacon);
    if (onBeacon && state.beaconHeldRounds >= 1) return 'victory';
  }
  return null;
}
function computeRank(state) {
  const heroesAlive = state.units.filter(u => u.alive && u.team === 'hero').length;
  const hpLeft = state.units.filter(u => u.team === 'hero')
    .reduce((sum, u) => sum + Math.max(0, u.hp), 0);
  const hpMax = state.units.filter(u => u.team === 'hero')
    .reduce((sum, u) => sum + u.maxHp, 0);
  let score = 100;
  score -= Math.max(0, state.round - state.mission.parRounds) * 7;
  score -= (6 - heroesAlive) * 14;
  score -= Math.round((1 - hpLeft / hpMax) * 30);
  if (score >= 88) return 'S';
  if (score >= 72) return 'A';
  if (score >= 55) return 'B';
  if (score >= 38) return 'C';
  return 'D';
}
