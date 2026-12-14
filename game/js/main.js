'use strict';
/* main.js — boot, game state, mouse/keyboard input, hero actions, enemy phase
   sequencing, and deterministic ?demo= scenes used for screenshots.
   Rules live in board/combat/turn-order/enemy-ai; this file wires them together. */

const state = {
  mission: MISSIONS[0], board: null, units: [], order: [], turnIndex: -1,
  round: 0, phase: 'hero', mode: 'move', abilityIndex: 0, selected: null, inspect: null,
  moveTiles: null, rangeTiles: null, areaPreview: null, pathPreview: null,
  hoverTile: null, cursorTile: { x: 1, y: 4 }, forecast: null, telegraph: [],
  log: [], floaters: [], particles: [], shake: 0, shakeOn: true, busy: false,
  difficulty: 'normal', cleared: {}, stats: { kills: 0 }, beaconHeldRounds: 0, over: false,
};
try { state.cleared = JSON.parse(localStorage.getItem('aurora-banner-cleared') || '{}'); } catch (e) { state.cleared = {}; }

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function unitAt(x, y) { return state.units.find(u => u.alive && unitOccupies(u, x, y)) || null; }
function activeHero() {
  const unit = currentUnit(state);
  return state.phase === 'hero' && unit && unit.team === 'hero' && !state.busy && !state.over ? unit : null;
}

function startMission(missionId) {
  const mission = missionById(missionId);
  state.mission = mission;
  state.board = buildBoard(mission);
  state.units = [];
  state.log = []; state.floaters = []; state.particles = []; state.telegraph = [];
  state.round = 0; state.over = false; state.busy = false; state.stats = { kills: 0 };
  state.beaconHeldRounds = 0; state.forecast = null; state.areaPreview = null; state.pathPreview = null;
  const diff = DIFFICULTIES[state.difficulty];
  for (const [kind, x, y] of mission.heroes) state.units.push(makeUnit(kind, x, y, 'hero'));
  for (const [kind, x, y] of mission.enemies) {
    const enemy = makeUnit(kind, x, y, 'enemy');
    enemy.maxHp = Math.round(enemy.maxHp * diff.enemyHp);
    enemy.hp = enemy.maxHp;
    enemy.atk = Math.max(1, enemy.atk + diff.enemyAtk);
    state.units.push(enemy);
  }
  hideOverlay();
  logEvent(state, '\u9873 ' + mission.name + ' — ' + mission.brief, 'gold');
  logEvent(state, mission.objective + '. Blue = move, red = attack range.', '');
  startRound(state);
  // Demo scenes stage their own activation; never let the AI run under them.
  if (!state.demoLock) beginNextActivation();
}

function beginNextActivation() {
  if (state.over) return;
  const result = checkVictory(state);
  if (result) return endMission(result);
  let unit = advanceToNextUnit(state);
  if (!unit) {
    // End of round: boss volley lands, beacon hold counts, new initiative.
    fireBossTelegraph(state);
    const onBeacon = state.units.some(u => u.alive && u.team === 'hero' &&
      tileAt(state.board, u.x, u.y) && tileAt(state.board, u.x, u.y).terrain.beacon);
    state.beaconHeldRounds = onBeacon ? state.beaconHeldRounds + 1 : 0;
    if (onBeacon) logEvent(state, '\u2728 The beacon is lit! Hold it to win!', 'gold');
    const after = checkVictory(state);
    if (after) return endMission(after);
    startRound(state);
    unit = advanceToNextUnit(state);
    if (!unit) return beginNextActivation();
  }
  state.selected = unit;
  state.inspect = unit;
  state.forecast = null; state.areaPreview = null; state.pathPreview = null;
  if (unit.team === 'hero') {
    state.phase = 'hero';
    setMode('move');
    logEvent(state, '\u2605 ' + unit.name + ' (' + unit.title + ') acts — 2 AP.', 'good');
    sfx('turn');
    refreshHud(state);
  } else {
    state.phase = 'enemy';
    state.moveTiles = null; state.rangeTiles = null;
    refreshHud(state);
    runEnemyActivation(unit);
  }
}

function endMission(result) {
  state.over = true;
  state.moveTiles = null; state.rangeTiles = null; state.forecast = null;
  refreshHud(state);
  showVictoryScreen(state, result);
}

function setMode(mode, abilityIndex) {
  const unit = activeHero() || currentUnit(state);
  state.mode = mode;
  if (abilityIndex !== undefined) state.abilityIndex = abilityIndex;
  state.forecast = null; state.areaPreview = null; state.pathPreview = null;
  state.moveTiles = null; state.rangeTiles = null;
  if (!unit || unit.team !== 'hero') { refreshHud(state); return; }
  // Move range stays visible in every mode: blue = move, red = strike range.
  if (unit.ap >= 1)
    state.moveTiles = reachableTiles(state.board, state.units, unit, movePointsFor(unit));
  if (mode === 'attack' && unit.ap >= 1)
    state.rangeTiles = tilesInRange(state.board, unit, unit.range);
  else if (mode === 'ability' && unit.ap >= 1) {
    const ability = ABILITIES[unit.abilities[state.abilityIndex]];
    state.rangeTiles = tilesInRange(state.board, unit, ability.range);
    logEvent(state, ability.icon + ' ' + ability.name + ': ' + ability.desc, '');
  }
  refreshHud(state);
}

function handleActionButton(action, index) {
  ensureAudio();
  const unit = activeHero();
  if (!unit) return;
  if (action === 'move') setMode('move');
  else if (action === 'attack') setMode('attack');
  else if (action === 'ability') {
    const id = unit.abilities[index];
    if ((unit.cooldowns[id] || 0) > 0) { logEvent(state, ABILITIES[id].name + ' is recharging.', 'bad'); return; }
    setMode('ability', index);
  } else if (action === 'overwatch') {
    if (unit.ap < 1) return;
    unit.overwatch = true;
    spendActionPoint(state, unit);
    logEvent(state, '\u{1F441} ' + unit.name + ' sets overwatch — will shoot the first corsair who moves in range.', 'good');
    sfx('select');
    afterHeroAction(unit);
  } else if (action === 'undo') {
    if (undoMove(state, unit)) setMode('move');
  } else if (action === 'wait') {
    logEvent(state, '\u23ED ' + unit.name + ' waits.', '');
    unit.ap = 0;
    beginNextActivation();
  }
}

function afterHeroAction(unit) {
  const result = checkVictory(state);
  if (result) return endMission(result);
  if (unit.ap <= 0) { setTimeout(beginNextActivation, 420); state.busy = true;
    setTimeout(() => { state.busy = false; }, 430); }
  else setMode(unit.movedFrom && !unit.actedThisTurn ? 'move' : 'attack');
  refreshHud(state);
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  state.busy = true;
  for (let i = 1; i < path.length; i++) {
    unit.x = path[i].x; unit.y = path[i].y;
    burstParticles(state, unit, 'rgba(255,255,255,0.9)', 3);
    sfx('move');
    await sleep(105);
    // Overwatch fire interrupts enemy movement.
    if (unit.team === 'enemy' && unit.alive) {
      for (const hero of state.units) {
        if (!hero.alive || hero.team !== 'hero' || !hero.overwatch) continue;
        if (distanceBetween(hero, unit) <= hero.range &&
            (hero.range === 1 || hasLineOfSight(state.board, hero.x, hero.y, unit.x, unit.y))) {
          hero.overwatch = false;
          logEvent(state, '\u{1F441} Overwatch! ' + hero.name + ' shoots ' + unit.name + '!', 'gold');
          resolveAttack(state, hero, unit, 0, 'overwatch');
          await sleep(320);
          break;
        }
      }
      if (!unit.alive) break;
    }
  }
  state.busy = false;
}

async function heroMoveTo(unit, x, y) {
  const reachable = state.moveTiles;
  const path = pathTo(reachable, unit.x, unit.y, x, y);
  if (!path) return;
  if (!unit.movedFrom) unit.movedFrom = { x: unit.x, y: unit.y };
  state.moveTiles = null; state.pathPreview = null;
  spendActionPoint(state, unit);
  await animateMove(unit, path);
  logEvent(state, '\u{1F45F} ' + unit.name + ' moves to ' + tileAt(state.board, x, y).terrain.name + '.', '');
  afterHeroAction(unit);
}

function heroAttack(unit, target) {
  spendActionPoint(state, unit);
  state.forecast = null; state.rangeTiles = null;
  resolveAttack(state, unit, target, 0, '');
  refreshHud(state);
  afterHeroAction(unit);
}

function heroAttackCrate(unit, tile) {
  spendActionPoint(state, unit);
  tile.crateHp -= unit.atk;
  burstParticlesAt(state, tile.x, tile.y, '#d9a05b', 18);
  sfx('boom');
  if (tile.crateHp <= 0) {
    logEvent(state, '\u{1F4E6} ' + unit.name + ' smashes the crate — cover gone, path open!', 'gold');
    tile.glyph = '.'; tile.terrain = TERRAIN['.'];
  } else logEvent(state, '\u{1F4E6} ' + unit.name + ' cracks the crate (' + tile.crateHp + ' HP left).', '');
  afterHeroAction(unit);
}

function heroUseAbility(unit, abilityId, tileX, tileY, target) {
  const ability = ABILITIES[abilityId];
  spendActionPoint(state, unit);
  unit.cooldowns[abilityId] = ability.cooldown + 1;
  state.forecast = null; state.rangeTiles = null; state.areaPreview = null;
  logEvent(state, ability.icon + ' ' + unit.name + ' uses ' + ability.name + '!', 'gold');
  if (ability.kind === 'strike' && target) {
    resolveAttack(state, unit, target, ability.power - unit.atk + 4, ability.name);
    if (target.alive && abilityId === 'shieldSlam') {
      applyStatus(state, target, 'slow', 2);
      const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
      const nx = target.x + dx, ny = target.y + dy;
      if (target.size === 1 && isPassable(state.board, nx, ny) && !unitAt(nx, ny)) {
        target.x = nx; target.y = ny;
        logEvent(state, '\u{1F4A8} ' + target.name + ' is shoved back!', 'good');
      }
    }
    if (target.alive && abilityId === 'pinningShot') applyStatus(state, target, 'slow', 2);
    if (target.alive && abilityId === 'frostLance') applyStatus(state, target, 'freeze', 1);
  } else if (ability.kind === 'area') {
    const tiles = areaTiles(state.board, tileX, tileY, ability.radius || 1);
    for (const t of tiles) burstParticlesAt(state, t.x, t.y,
      abilityId === 'auroraNova' ? '#c084fc' : abilityId === 'tonicMist' ? '#7CFC9A' : '#ff8a3c', 12);
    sfx(abilityId === 'tonicMist' ? 'heal' : 'boom');
    shakeScreen(state, 5);
    for (const victim of state.units.slice()) {
      if (!victim.alive) continue;
      const inside = tiles.some(t => unitOccupies(victim, t.x, t.y));
      if (!inside) continue;
      if (abilityId === 'tonicMist') {
        if (victim.team === 'hero') healUnit(state, victim, ability.power, ability.name);
      } else if (victim.team === 'enemy') {
        applyDamage(state, victim, Math.max(1, ability.power + 3 - victim.def), ability.name);
        if (victim.alive && (abilityId === 'auroraNova' || abilityId === 'emberFlask'))
          applyStatus(state, victim, 'burn', 2);
      }
    }
  } else if (ability.kind === 'heal' && target) {
    healUnit(state, target, ability.power, unit.name);
  } else if (ability.kind === 'shield' && target) {
    target.statuses.shield = (target.statuses.shield || 0) + ability.power;
    logEvent(state, '\u{1F6E1} ' + target.name + ' gains an ' + ability.power + '-point shield.', 'good');
    burstParticles(state, target, '#7dd3fc', 16); sfx('heal');
  } else if (ability.kind === 'buff' && target) {
    applyStatus(state, target, 'haste', 2);
    target.ap = Math.min(3, target.ap + 1);
    sfx('heal');
  } else if (ability.kind === 'dash' && target) {
    // Comet Charge: land beside the target, then strike.
    const spots = [[1,0],[-1,0],[0,1],[0,-1]]
      .map(([dx, dy]) => ({ x: target.x + dx, y: target.y + dy }))
      .filter(p => isPassable(state.board, p.x, p.y) && !unitAt(p.x, p.y));
    if (spots.length) { unit.x = spots[0].x; unit.y = spots[0].y; }
    burstParticles(state, unit, '#f9a8d4', 22);
    resolveAttack(state, unit, target, 3, ability.name);
  }
  refreshHud(state);
  afterHeroAction(unit);
}

async function runEnemyActivation(enemy) {
  state.busy = true;
  await sleep(520);
  if (state.over) { state.busy = false; return; }
  if (enemy.kind === 'boss') {
    state.telegraph = bossTelegraphTiles(state, enemy);
    if (state.telegraph.length) {
      logEvent(state, '\u26A0 Veskar paints a cannon volley — red tiles explode next round!', 'bad');
      sfx('boom');
    }
  }
  const steps = planEnemyTurn(state, enemy);
  for (const step of steps) {
    if (!enemy.alive || state.over) break;
    if (step.type === 'move') {
      state.busy = false;
      await animateMove(enemy, step.path);
      state.busy = true;
      logEvent(state, '\u{1F45F} ' + enemy.name + ' advances.', 'bad');
      refreshHud(state);
      await sleep(240);
    } else if (step.type === 'attack' && step.target.alive) {
      state.inspect = enemy;
      state.forecast = Object.assign(forecastAttack(state.board, state.units, enemy, step.target, 0),
                                     { attacker: enemy, defender: step.target });
      refreshHud(state);
      await sleep(620);
      state.forecast = null;
      resolveAttack(state, enemy, step.target, 0, '');
      if (enemy.kind === 'hexer' && step.target.alive) applyStatus(state, step.target, 'poison', 2);
      if (enemy.kind === 'skitter' && step.target.alive && Math.random() < 0.4)
        applyStatus(state, step.target, 'poison', 2);
      refreshHud(state);
      await sleep(420);
    } else if (step.type === 'hex') {
      const hero = state.units.filter(u => u.alive && u.team === 'hero')
        .sort((a, b) => a.hp - b.hp)[0];
      if (hero) { applyStatus(state, hero, 'poison', 2); sfx('shoot'); }
      await sleep(320);
    }
  }
  state.busy = false;
  const result = checkVictory(state);
  if (result) return endMission(result);
  beginNextActivation();
}

function updateHover(tileX, tileY) {
  state.hoverTile = { x: tileX, y: tileY };
  state.cursorTile = { x: tileX, y: tileY };
  const unit = activeHero();
  const hovered = unitAt(tileX, tileY);
  if (hovered) state.inspect = hovered;
  else if (unit) state.inspect = unit;
  state.pathPreview = null; state.areaPreview = null;
  if (unit && state.mode === 'move' && state.moveTiles && state.moveTiles.has(tileX + ',' + tileY))
    state.pathPreview = pathTo(state.moveTiles, unit.x, unit.y, tileX, tileY);
  if (unit && (state.mode === 'attack' || state.mode === 'ability')) {
    const ability = state.mode === 'ability' ? ABILITIES[unit.abilities[state.abilityIndex]] : null;
    if (ability && ability.kind === 'area' && state.rangeTiles && state.rangeTiles.has(tileX + ',' + tileY))
      state.areaPreview = areaTiles(state.board, tileX, tileY, ability.radius || 1);
    if (hovered && hovered.team === 'enemy' && state.rangeTiles &&
        [...unitFootprint(hovered)].some(t => state.rangeTiles.has(t.x + ',' + t.y))) {
      const bonus = ability && ability.kind === 'strike' ? ability.power - unit.atk + 4 : 0;
      state.forecast = Object.assign(forecastAttack(state.board, state.units, unit, hovered, bonus),
                                     { attacker: unit, defender: hovered });
    } else if (!state.demoLock) state.forecast = null;
  }
  renderUnitCard(state);
  renderForecastPanel(state);
}

function handleTileClick(tileX, tileY) {
  ensureAudio();
  const unit = activeHero();
  const clicked = unitAt(tileX, tileY);
  if (clicked) { state.inspect = clicked; renderUnitCard(state); }
  if (!unit) return;
  const key = tileX + ',' + tileY;
  if (state.mode === 'move' && state.moveTiles && state.moveTiles.has(key)) {
    heroMoveTo(unit, tileX, tileY);
    return;
  }
  if (state.mode === 'attack' && state.rangeTiles) {
    const tile = tileAt(state.board, tileX, tileY);
    if (clicked && clicked.team === 'enemy' &&
        unitFootprint(clicked).some(t => state.rangeTiles.has(t.x + ',' + t.y))) {
      if (unit.range > 1 && !hasLineOfSight(state.board, unit.x, unit.y, clicked.x, clicked.y)) {
        logEvent(state, '\u{1F332} No line of sight — forest or crate blocks the shot!', 'bad');
        return;
      }
      heroAttack(unit, clicked);
      return;
    }
    if (tile && tile.glyph === 'C' && tile.crateHp > 0 && state.rangeTiles.has(key)) {
      heroAttackCrate(unit, tile);
      return;
    }
  }
  if (state.mode === 'ability' && state.rangeTiles && state.rangeTiles.has(key)) {
    const abilityId = unit.abilities[state.abilityIndex];
    const ability = ABILITIES[abilityId];
    if (ability.kind === 'area') heroUseAbility(unit, abilityId, tileX, tileY, clicked);
    else if ((ability.kind === 'heal' || ability.kind === 'shield' || ability.kind === 'buff') &&
             clicked && clicked.team === 'hero') heroUseAbility(unit, abilityId, tileX, tileY, clicked);
    else if ((ability.kind === 'strike' || ability.kind === 'dash') &&
             clicked && clicked.team === 'enemy') heroUseAbility(unit, abilityId, tileX, tileY, clicked);
    else logEvent(state, ability.icon + ' ' + ability.name + ' needs a valid target in the red tiles.', 'bad');
    return;
  }
  if (clicked && clicked.team === 'hero' && clicked !== unit)
    logEvent(state, '\u2605 ' + clicked.name + ' acts later in the ribbon (speed ' + effectiveSpeed(clicked) + ').', '');
}

function canvasTileFromEvent(event) {
  const rect = canvasEl.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / rect.width * state.board.width);
  const y = Math.floor((event.clientY - rect.top) / rect.height * state.board.height);
  if (x < 0 || y < 0 || x >= state.board.width || y >= state.board.height) return null;
  return { x, y };
}

function bindInput() {
  canvasEl = el('board');
  ctx = canvasEl.getContext('2d');
  canvasEl.addEventListener('mousemove', event => {
    const tile = canvasTileFromEvent(event);
    if (tile) updateHover(tile.x, tile.y);
  });
  canvasEl.addEventListener('click', event => {
    const tile = canvasTileFromEvent(event);
    if (tile) handleTileClick(tile.x, tile.y);
  });
  document.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    const cursor = state.cursorTile;
    if (key === 'arrowleft' || key === 'a') cursor.x = Math.max(0, cursor.x - 1);
    else if (key === 'arrowright' || key === 'd') cursor.x = Math.min(state.board.width - 1, cursor.x + 1);
    else if (key === 'arrowup' || key === 'w') cursor.y = Math.max(0, cursor.y - 1);
    else if (key === 'arrowdown' || key === 's') cursor.y = Math.min(state.board.height - 1, cursor.y + 1);
    else if (key === 'enter') { handleTileClick(cursor.x, cursor.y); return; }
    else if (key === ' ') { event.preventDefault(); handleActionButton('wait', 0); return; }
    else if (key === '1') { handleActionButton('ability', 0); return; }
    else if (key === '2') { handleActionButton('ability', 1); return; }
    else if (key === 'u') { handleActionButton('undo', 0); return; }
    else if (key === 'm') { toggleSound(); updateSoundButton(); return; }
    else if (key === 'h') { showHelpScreen(state, false); return; }
    else if (key === 'escape') { hideOverlay(); setMode('move'); return; }
    else return;
    event.preventDefault();
    updateHover(cursor.x, cursor.y);
  });
  el('btn-help').addEventListener('click', () => showHelpScreen(state, false));
  el('btn-menu').addEventListener('click', () => showTitleScreen(state));
  el('btn-sound').addEventListener('click', () => { ensureAudio(); toggleSound(); updateSoundButton(); });
  el('btn-shake').addEventListener('click', event => {
    state.shakeOn = !state.shakeOn;
    event.target.textContent = 'Shake: ' + (state.shakeOn ? 'On' : 'Off');
  });
}
function updateSoundButton() {
  el('btn-sound').innerHTML = soundOn ? '\u{1F50A} Sound' : '\u{1F507} Muted';
}

/* ---- Deterministic demo scenes for screenshots: real game states, staged. ---- */
function stageDemoScene(name) {
  state.demoLock = true;
  if (name === 'cover') {
    startMission('beacon-hill');
    state.round = 3;
    const place = (kind, x, y, hp) => {
      const u = state.units.find(v => v.kind === kind);
      u.x = x; u.y = y; if (hp) u.hp = hp; return u;
    };
    const knight = place('knight', 5, 4, 29);
    place('archer', 3, 2, 24); place('mage', 4, 6, 19);
    place('healer', 3, 5, 25); place('lancer', 6, 6, 24); place('alchemist', 4, 3, 26);
    const raider = state.units.find(u => u.kind === 'raider');
    raider.x = 6; raider.y = 4; raider.hp = 14;
    const others = state.units.filter(u => u.team === 'enemy' && u !== raider);
    const spots = [[9,3],[10,5],[8,6],[10,2],[8,1],[11,7]];
    others.forEach((u, i) => { u.x = spots[i][0]; u.y = spots[i][1]; u.hp = Math.max(9, u.hp - i * 3); });
    const hexer = state.units.find(u => u.kind === 'hexer');
    hexer.statuses.burn = 2;
    knight.statuses.shield = 8;
    state.units.find(u => u.kind === 'mage').statuses.haste = 2;
    state.order = buildInitiativeOrder(state.units);
    state.turnIndex = state.order.indexOf(knight);
    knight.ap = 2;
    state.phase = 'hero'; state.selected = knight; state.inspect = knight;
    state.moveTiles = reachableTiles(state.board, state.units, knight, movePointsFor(knight));
    state.rangeTiles = tilesInRange(state.board, knight, knight.range);
    state.pathPreview = [{x:5,y:4},{x:5,y:5},{x:6,y:5},{x:7,y:5}];
    state.hoverTile = { x: 6, y: 4 };
    state.forecast = Object.assign(forecastAttack(state.board, state.units, knight, raider, 0),
                                   { attacker: knight, defender: raider });
    state.mode = 'attack';
    logEvent(state, '\u{1F525} Hexer is burning! Vela hasted Mira.', 'gold');
    logEvent(state, '\u{1F6E1} Bryn raises Banner Guard — shield 8.', 'good');
    logEvent(state, '\u2605 Bryn acts — flanked raider in range!', 'good');
    refreshHud(state);
  } else if (name === 'ability') {
    startMission('seize-beacon');
    state.round = 4;
    const mage = state.units.find(u => u.kind === 'mage');
    mage.x = 6; mage.y = 4; mage.hp = 20;
    const place = (kind, x, y, hp) => { const u = state.units.find(v => v.kind === kind); u.x = x; u.y = y; if (hp) u.hp = hp; return u; };
    place('knight', 5, 5, 31); place('archer', 4, 2, 22); place('healer', 4, 6, 25);
    place('lancer', 5, 3, 26); place('alchemist', 3, 4, 24);
    const foes = state.units.filter(u => u.team === 'enemy');
    const spots = [[8,4],[8,3],[9,5],[10,2],[9,7],[7,6],[11,6]];
    foes.forEach((u, i) => { u.x = spots[i][0]; u.y = spots[i][1]; });
    foes[1].statuses.freeze = 1; foes[2].statuses.burn = 2;
    state.order = buildInitiativeOrder(state.units);
    state.turnIndex = state.order.indexOf(mage);
    mage.ap = 2; state.phase = 'hero'; state.selected = mage; state.inspect = mage;
    state.mode = 'ability'; state.abilityIndex = 0;
    state.rangeTiles = tilesInRange(state.board, mage, 3);
    state.areaPreview = areaTiles(state.board, 8, 4, 1);
    state.hoverTile = { x: 8, y: 4 };
    const warden = foes[0];
    state.forecast = Object.assign(forecastAttack(state.board, state.units, mage, warden, 2),
                                   { attacker: mage, defender: warden });
    logEvent(state, '\u2728 Vela channels Aurora Nova over the plaza!', 'gold');
    logEvent(state, '\u2744 Raider frozen solid. Beacon in reach!', 'good');
    refreshHud(state);
  } else if (name === 'boss') {
    startMission('veskar');
    state.round = 5;
    const lancer = state.units.find(u => u.kind === 'lancer');
    const place = (kind, x, y, hp) => { const u = state.units.find(v => v.kind === kind); u.x = x; u.y = y; if (hp) u.hp = hp; return u; };
    place('knight', 6, 5, 27); place('archer', 4, 2, 21); place('mage', 5, 7, 18);
    place('healer', 4, 6, 25); lancer.x = 7; lancer.y = 4; lancer.hp = 23;
    place('alchemist', 5, 3, 24);
    const boss = state.units.find(u => u.kind === 'boss');
    boss.hp = 54;
    state.telegraph = [{x:6,y:5},{x:7,y:5},{x:6,y:6},{x:5,y:5},{x:6,y:4},{x:7,y:6}];
    state.order = buildInitiativeOrder(state.units);
    state.turnIndex = state.order.indexOf(lancer);
    lancer.ap = 2; state.phase = 'hero'; state.selected = lancer; state.inspect = lancer;
    state.mode = 'attack';
    state.moveTiles = reachableTiles(state.board, state.units, lancer, movePointsFor(lancer));
    state.rangeTiles = tilesInRange(state.board, lancer, 2);
    state.pathPreview = [{x:7,y:4},{x:7,y:3},{x:8,y:3}];
    state.hoverTile = { x: 9, y: 4 };
    state.forecast = Object.assign(forecastAttack(state.board, state.units, lancer, boss, 0),
                                   { attacker: lancer, defender: boss });
    logEvent(state, '\u26A0 Veskar paints a cannon volley — red tiles explode next round!', 'bad');
    logEvent(state, '\u2604 Kaito lines up Comet Charge on the Captain!', 'gold');
    refreshHud(state);
  } else if (name === 'victory') {
    startMission('beacon-hill');
    state.round = 5;
    state.stats.kills = 7;
    state.units.filter(u => u.team === 'enemy').forEach(u => { u.alive = false; u.hp = 0; });
    state.units.filter(u => u.team === 'hero').forEach((u, i) => { u.hp = u.maxHp - i * 2; });
    state.order = buildInitiativeOrder(state.units);
    state.turnIndex = 0;
    logEvent(state, '\u{1F3C6} All corsairs routed — Beacon Hill is ours!', 'gold');
    refreshHud(state);
    showVictoryScreen(state, 'victory');
  } else if (name === 'title') {
    startMission('beacon-hill');
    showTitleScreen(state);
  }
}

function bootGame() {
  bindInput();
  renderTerrainLegend();
  const demo = new URLSearchParams(location.search).get('demo');
  if (demo) { state.demoLock = true; stageDemoScene(demo); }
  else { startMission('beacon-hill'); showTitleScreen(state); }
  const frame = timeMs => { drawBoard(state, timeMs); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
}
document.addEventListener('DOMContentLoaded', bootGame);
