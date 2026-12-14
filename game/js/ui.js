'use strict';
/* ui.js — everything around the board: initiative ribbon, unit card, damage
   forecast panel, action buttons, battle log, terrain legend, and the
   title / campaign / help / victory overlays. */

function el(id) { return document.getElementById(id); }
function logEvent(state, message, cssClass) {
  state.log.push({ message, cssClass: cssClass || '' });
  if (state.log.length > 60) state.log.shift();
  const box = el('combat-log');
  if (!box) return;
  box.innerHTML = state.log.slice(-30)
    .map(entry => '<div class="' + entry.cssClass + '">' + entry.message + '</div>').join('');
  box.scrollTop = box.scrollHeight;
  el('status').textContent = message.replace(/<[^>]+>/g, '');
}

function renderInitiativeRibbon(state) {
  const ribbon = el('initiative-ribbon');
  ribbon.innerHTML = state.order.map((unit, i) => {
    const cls = ['ribbon-chip', unit.team === 'enemy' ? 'enemy' : '',
                 i === state.turnIndex ? 'active' : '', i < state.turnIndex || !unit.alive ? 'done' : ''].join(' ');
    const shortName = unit.team === 'hero' ? unit.name
      : unit.title.replace('CAPTAIN ', '').replace('Corsair ', '').replace('Deck ', '')
          .replace('Umbral ', '').replace('Hull ', '').replace('Rigging ', '').replace('Chain ', '');
    return '<div class="' + cls + '" title="' + unit.title + ' · speed ' + effectiveSpeed(unit) + '">' +
      '<span class="chip-face" style="background:' + unit.color + '">' + shortName[0] + '</span>' +
      '<span>' + shortName.replace('Crossbow', 'Xbow') + '<br><span class="chip-hp">' + Math.max(0, unit.hp) + ' HP</span></span></div>';
  }).join('');
  el('round-label').textContent = 'Round ' + state.round;
  const active = currentUnit(state);
  const phase = el('phase-label');
  if (state.phase === 'enemy') { phase.textContent = '\u2620 Enemy turn'; phase.style.background = '#ffe0d6'; phase.style.color = '#a30000'; }
  else if (active) { phase.textContent = '\u2605 ' + active.name + ' acts · ' + active.ap + ' AP'; phase.style.background = '#d8ffe9'; phase.style.color = '#0b7a55'; }
}

function statusTagsHtml(unit) {
  const keys = Object.keys(unit.statuses);
  if (!keys.length) return '<span style="color:#8aa3c7">No status effects</span>';
  return keys.map(status => {
    const info = STATUS_INFO[status];
    const value = status === 'shield' ? ' ' + unit.statuses[status] : ' ' + unit.statuses[status] + 'r';
    return '<span class="status-tag" style="background:' + info.color + '">' + info.icon + ' ' + info.label + value + '</span>';
  }).join('');
}

function renderUnitCard(state) {
  const unit = state.inspect || currentUnit(state);
  const card = el('unit-card');
  if (!unit) { card.innerHTML = '<div class="panel-title">UNIT</div>'; return; }
  const frac = Math.max(0, unit.hp / unit.maxHp) * 100;
  const abilities = unit.abilities.map(id => {
    const ab = ABILITIES[id], cd = unit.cooldowns[id] || 0;
    return '<div class="ability-chip"><b>' + ab.icon + ' ' + ab.name + '</b>' +
      (cd ? ' <span style="color:#c62828">(ready in ' + cd + ')</span>' : '') +
      '<br>' + ab.desc + '</div>';
  }).join('');
  card.innerHTML =
    '<div class="panel-title">' + (unit.team === 'hero' ? '\u2605 AURORA BANNER HERO' : '\u2620 UMBRAL CORSAIR') + '</div>' +
    '<div class="unit-head"><div class="unit-portrait" style="background:' + unit.color + '">' + unit.name[0] + '</div>' +
    '<div style="flex:1"><div class="unit-name">' + unit.name + '</div>' +
    '<div class="unit-class">' + unit.title + ' · Speed ' + effectiveSpeed(unit) + '</div>' +
    '<div class="hp-bar"><div class="hp-fill' + (frac < 30 ? ' low' : '') + '" style="width:' + frac + '%"></div>' +
    '<div class="hp-text">HP ' + Math.max(0, unit.hp) + ' / ' + unit.maxHp + '</div></div></div>' +
    (unit.team === 'hero' && currentUnit(state) === unit
      ? '<div class="ap-pips" title="Action points">' + '\u25CF'.repeat(unit.ap) + '\u25CB'.repeat(2 - unit.ap) + '</div>' : '') +
    '</div>' +
    '<div class="stat-row">' +
    '<span class="stat-pill">\u9876 ATK <b>' + unit.atk + '</b></span>' +
    '<span class="stat-pill">\u{1F6E1} DEF <b>' + unit.def + '</b></span>' +
    '<span class="stat-pill">\u{1F45F} MOVE <b>' + movePointsFor(unit) + '</b></span>' +
    '<span class="stat-pill">\u{1F3AF} RANGE <b>' + unit.range + '</b></span>' +
    '<span class="stat-pill">Terrain <b>' + tileAt(state.board, unit.x, unit.y).terrain.name + '</b></span></div>' +
    '<div class="status-row">' + statusTagsHtml(unit) + '</div>' +
    (abilities ? '<div class="ability-list">' + abilities + '</div>' : '');
}

function renderForecastPanel(state) {
  const panel = el('forecast-panel');
  const fc = state.forecast;
  if (!fc) {
    panel.className = 'idle';
    panel.innerHTML = '<div class="panel-title">\u{1F3AF} DAMAGE FORECAST</div>' +
      '<div style="font-size:14.5px;font-weight:800;color:#5a6b8c">Blue tiles = move · Red tiles = attack range.<br>' +
      'Hover an enemy in range to preview hit %, damage, crit and counter — then click to strike!</div>';
    return;
  }
  panel.className = '';
  const counter = fc.counter
    ? 'Counter: <b>' + fc.counter.hit + '%</b> for <b>' + fc.counter.dmg + '</b> dmg'
    : 'No counterattack \u2714';
  panel.innerHTML =
    '<div class="panel-title">\u{1F3AF} DAMAGE FORECAST — click target to confirm</div>' +
    '<div class="forecast-vs"><div class="forecast-side"><div class="fname" style="color:' + fc.attacker.color + '">' +
      fc.attacker.icon + ' ' + fc.attacker.name + '</div><div class="fhp">HP ' + fc.attacker.hp + '/' + fc.attacker.maxHp + '</div></div>' +
    '<div class="forecast-mid">\u9876 VS \u9876</div>' +
    '<div class="forecast-side"><div class="fname" style="color:' + fc.defender.color + '">' +
      fc.defender.icon + ' ' + fc.defender.name + '</div><div class="fhp">HP ' + fc.defender.hp + '/' + fc.defender.maxHp +
      (fc.lethal ? ' · <span style="color:#c62828">LETHAL!</span>' : '') + '</div></div></div>' +
    '<div class="forecast-nums">' +
    '<div class="forecast-num"><div class="big">' + fc.hit + '%</div><div class="cap">HIT CHANCE</div></div>' +
    '<div class="forecast-num"><div class="big">' + fc.dmg + '</div><div class="cap">DAMAGE</div></div>' +
    '<div class="forecast-num"><div class="big">' + fc.crit + '%</div><div class="cap">CRIT x1.6</div></div></div>' +
    '<div class="forecast-note">' + counter + (fc.notes.length ? ' · ' + fc.notes.join(' · ') : '') + '</div>';
}

function renderActionBar(state) {
  const bar = el('action-bar');
  const unit = currentUnit(state);
  const heroTurn = state.phase === 'hero' && unit && unit.team === 'hero' && !state.busy;
  const mode = state.mode;
  const abilityButtons = (unit && unit.team === 'hero' ? unit.abilities : []).map((id, i) => {
    const ab = ABILITIES[id], cd = unit.cooldowns[id] || 0;
    const disabled = !heroTurn || unit.ap < 1 || cd > 0;
    return '<button data-action="ability" data-index="' + i + '" ' + (disabled ? 'disabled' : '') +
      ' class="' + (mode === 'ability' && state.abilityIndex === i ? 'armed' : '') + '" title="' + ab.desc + '">' +
      '\u2605 ' + ab.name + (cd ? ' (' + cd + ')' : '') + '</button>';
  }).join('');
  bar.innerHTML =
    '<button data-action="move" class="' + (mode === 'move' ? 'armed' : 'primary') + '" ' +
      (!heroTurn || unit.ap < 1 ? 'disabled' : '') + '>\u25B6 Move</button>' +
    '<button data-action="attack" class="' + (mode === 'attack' ? 'armed' : 'primary') + '" ' +
      (!heroTurn || unit.ap < 1 ? 'disabled' : '') + '>\u2694 Attack</button>' +
    '<button data-action="overwatch" ' + (!heroTurn || unit.ap < 1 ? 'disabled' : '') + '>\u25CE Overwatch</button>' +
    abilityButtons +
    '<button data-action="undo" ' + (!heroTurn || !unit.movedFrom ? 'disabled' : '') + '>\u21A9 Undo Move</button>' +
    '<button data-action="wait" ' + (!heroTurn ? 'disabled' : '') + '>\u23ED Wait / End Turn</button>';
  bar.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => handleActionButton(btn.dataset.action, Number(btn.dataset.index || 0)));
  });
}

function renderTerrainLegend() {
  const items = [
    ['#3fae5a', 'Forest: cover -25%'], ['#f2c14e', 'High: +10% hit'],
    ['#38b6e8', 'Sky-void'], ['#c98a4b', 'Bridge'],
    ['#ffe9a8', 'Shrine: heal'], ['#d9a05b', 'Crate: breakable'],
    ['#2563eb', 'Blue = move'], ['#e02020', 'Red = range'],
  ];
  el('terrain-legend').innerHTML = items.map(([color, label]) =>
    '<span class="legend-item"><span class="legend-swatch" style="background:' + color + '"></span>' + label + '</span>').join('');
}

function refreshHud(state) {
  renderInitiativeRibbon(state);
  renderUnitCard(state);
  renderForecastPanel(state);
  renderActionBar(state);
  el('objective-banner').textContent = state.mission.objective;
}

function showOverlay(html) {
  const overlay = el('overlay');
  overlay.innerHTML = html;
  overlay.classList.add('show');
  return overlay;
}
function hideOverlay() { el('overlay').classList.remove('show'); el('overlay').innerHTML = ''; }

function showTitleScreen(state) {
  const missions = MISSIONS.map(m =>
    '<div class="mission-card" data-mission="' + m.id + '"><h3>' + m.name + '</h3>' +
    '<div class="mobj">' + m.objective.replace('Objective: ', '') + '</div><p>' + m.brief + '</p>' +
    '<div class="mmeta">6 heroes vs ' + m.enemies.length + ' corsairs · par ' + m.parRounds + ' rounds' +
    (state.cleared[m.id] ? ' · \u2605 CLEARED rank ' + state.cleared[m.id] : '') + '</div></div>').join('');
  const overlay = showOverlay(
    '<div class="sheet"><h1><span class="aurora">AURORA BANNER</span><br>TACTICS</h1>' +
    '<p>\u9873 The sky-island banner company vs the Umbral Corsairs. Six heroes, speed-based turn order, ' +
    '2 action points each, terrain that matters — forest cover, high ground, bridges over the sky-void, ' +
    'healing shrines and breakable crates. Every attack is forecast before you commit.</p>' +
    '<div class="diff-row">' + Object.keys(DIFFICULTIES).map(key =>
      '<button data-diff="' + key + '" class="' + (state.difficulty === key ? 'sel' : '') + '">' +
      DIFFICULTIES[key].label + '</button>').join('') + '</div>' +
    '<div class="mission-grid">' + missions + '</div>' +
    '<button class="big-btn" id="btn-start">\u9876 Start Mission 1</button> ' +
    '<button id="btn-howto" style="font-size:17px;padding:11px 22px">? How to Play</button>' +
    '<p style="font-size:13.5px">Mouse: click tiles &amp; buttons · Keys: <kbd>Arrows</kbd> cursor, <kbd>Enter</kbd> confirm, ' +
    '<kbd>1</kbd>/<kbd>2</kbd> abilities, <kbd>Space</kbd> wait, <kbd>U</kbd> undo, <kbd>M</kbd> mute</p></div>');
  overlay.querySelectorAll('[data-mission]').forEach(card =>
    card.addEventListener('click', () => { ensureAudio(); startMission(card.dataset.mission); }));
  overlay.querySelectorAll('[data-diff]').forEach(btn =>
    btn.addEventListener('click', () => { state.difficulty = btn.dataset.diff; showTitleScreen(state); }));
  el('btn-start').addEventListener('click', () => { ensureAudio(); startMission('beacon-hill'); });
  el('btn-howto').addEventListener('click', () => showHelpScreen(state, true));
}

function showHelpScreen(state, fromTitle) {
  const overlay = showOverlay(
    '<div class="sheet"><h2>\u9873 How to Play</h2><div class="help-cols">' +
    '<div><h3>Your turn (2 AP)</h3><ul>' +
    '<li>Units act in <b>speed order</b> — watch the ribbon on top.</li>' +
    '<li><b>Blue tiles</b> = where you can move (1 AP). The orange arrow previews your path.</li>' +
    '<li><b>Red tiles</b> = attack range. Hover an enemy for the <b>forecast</b>: hit %, damage, crit, counter.</li>' +
    '<li>Each hero has <b>2 abilities</b> (keys <kbd>1</kbd> <kbd>2</kbd>) plus <b>Overwatch</b> and <b>Undo Move</b>.</li>' +
    '<li>Combine: freeze + flank, haste the lancer, shield the knight, burn the cluster.</li></ul></div>' +
    '<div><h3>Terrain &amp; tricks</h3><ul>' +
    '<li>\u{1F332} <b>Forest</b>: -25% to be hit, blocks shots. \u26F0 <b>High ground</b>: +10% hit, +2 dmg.</li>' +
    '<li>\u26E9 <b>Shrine</b> heals 4 HP. \u{1F4E6} <b>Crates</b> give cover and can be smashed.</li>' +
    '<li>Stand beside a foe an ally is fighting: <b>flanking</b> +15% hit, +2 dmg.</li>' +
    '<li>\u{1F525} Burn / \u2623 Poison tick each turn. \u2744 Freeze skips a turn. \u{1F6E1} Shield absorbs damage.</li>' +
    '<li>Captain Veskar paints <b>red telegraph tiles</b> — they explode next round. Move!</li></ul></div></div>' +
    '<button class="big-btn" id="btn-close-help">Back to Battle</button></div>');
  el('btn-close-help').addEventListener('click', () => {
    if (fromTitle) showTitleScreen(state); else hideOverlay();
  });
}

function showVictoryScreen(state, result) {
  const rank = result === 'victory' ? computeRank(state) : '\u2620';
  const heroesAlive = state.units.filter(u => u.alive && u.team === 'hero').length;
  const nextIndex = MISSIONS.findIndex(m => m.id === state.mission.id) + 1;
  const overlay = showOverlay(
    '<div class="sheet"><h2>' + (result === 'victory' ? '\u{1F3C6} VICTORY!' : '\u2620 DEFEAT') + '</h2>' +
    '<div class="rank-letter">' + rank + '</div>' +
    '<p>' + (result === 'victory'
      ? 'The aurora banner flies over ' + state.mission.name.split('· ')[1] + ' once more!'
      : 'The corsairs take the island... this time. Regroup and try again, Captain.') + '</p>' +
    '<div class="result-stats">' +
    '<div class="result-stat"><div class="big">' + state.round + '</div><div class="cap">ROUNDS (PAR ' + state.mission.parRounds + ')</div></div>' +
    '<div class="result-stat"><div class="big">' + heroesAlive + '/6</div><div class="cap">HEROES STANDING</div></div>' +
    '<div class="result-stat"><div class="big">' + state.stats.kills + '</div><div class="cap">CORSAIRS DEFEATED</div></div>' +
    '<div class="result-stat"><div class="big">' + rank + '</div><div class="cap">MISSION RANK</div></div></div>' +
    (result === 'victory' && nextIndex < MISSIONS.length
      ? '<button class="big-btn" id="btn-next">\u9876 Next: ' + MISSIONS[nextIndex].name + '</button> ' : '') +
    '<button class="big-btn" id="btn-retry" style="background:linear-gradient(180deg,#ffd94d,#ffb400);color:#4a3200;border-color:#7a5200">\u21BB Play Again</button> ' +
    '<button id="btn-campaign" style="font-size:17px;padding:11px 22px">Campaign Map</button></div>');
  if (result === 'victory') {
    state.cleared[state.mission.id] = rank;
    try { localStorage.setItem('aurora-banner-cleared', JSON.stringify(state.cleared)); } catch (e) { /* offline file */ }
    sfx('victory');
  }
  const next = el('btn-next');
  if (next) next.addEventListener('click', () => startMission(MISSIONS[nextIndex].id));
  el('btn-retry').addEventListener('click', () => startMission(state.mission.id));
  el('btn-campaign').addEventListener('click', () => showTitleScreen(state));
}
