'use strict';
/* combat.js — the forecast maths and attack resolution: hit chance, damage,
   crits, counters, flanking, high ground, cover, and status effects.
   The forecast panel and the resolver share forecastAttack(), so the numbers
   the player sees are exactly the numbers that get rolled. */

const STATUS_INFO = {
  burn:   { label: 'Burn',   icon: '\u{1F525}', color: '#ea580c' },
  freeze: { label: 'Freeze', icon: '\u2744',    color: '#0284c7' },
  poison: { label: 'Poison', icon: '\u2623',    color: '#65a30d' },
  shield: { label: 'Shield', icon: '\u{1F6E1}', color: '#2563eb' },
  haste:  { label: 'Haste',  icon: '\u26A1',    color: '#d97706' },
  slow:   { label: 'Slow',   icon: '\u{1F40C}', color: '#7c3aed' },
};

function clampChance(v) { return Math.max(5, Math.min(100, Math.round(v))); }
// Expected damage per swing, used by the AI and handy for balance checks.
function expectedDamage(forecast) {
  return forecast.dmg * forecast.hit / 100 * (1 + forecast.crit / 100 * 0.6);
}

function flankBonus(units, attacker, defender) {
  // +15 hit / +2 damage when an ally of the attacker stands beside the defender.
  for (const u of units) {
    if (!u.alive || u === attacker || u.team !== attacker.team) continue;
    if (distanceBetween(u, defender) === 1) return { hit: 15, dmg: 2 };
  }
  return { hit: 0, dmg: 0 };
}

function forecastAttack(board, units, attacker, defender, powerBonus) {
  const dist = distanceBetween(attacker, defender);
  const cover = coverAt(board, defender.x, defender.y);
  const high = isHighGround(board, attacker.x, attacker.y) && !isHighGround(board, defender.x, defender.y);
  const flank = flankBonus(units, attacker, defender);
  let hit = attacker.hit - cover + flank.hit + (high ? 10 : 0);
  if (defender.statuses.freeze) hit += 15;
  if (attacker.statuses.slow) hit -= 10;
  const crit = 10 + (high ? 10 : 0) + (flank.hit ? 5 : 0);
  const rawDmg = attacker.atk + (powerBonus || 0) - defender.def + flank.dmg + (high ? 2 : 0);
  const dmg = Math.max(1, rawDmg);
  // Counterattack: defender strikes back if the attacker is inside its range.
  let counter = null;
  if (dist <= defender.range && defender.alive && !defender.statuses.freeze) {
    const cCover = coverAt(board, attacker.x, attacker.y);
    counter = {
      hit: clampChance(defender.hit - cCover),
      dmg: Math.max(1, defender.atk - attacker.def),
    };
  }
  const notes = [];
  if (cover) notes.push('Cover -' + cover + '%');
  if (high) notes.push('High ground +10% / +2 dmg');
  if (flank.hit) notes.push('Flanked! +15% / +2 dmg');
  if (defender.statuses.freeze) notes.push('Frozen target +15%');
  return { hit: clampChance(hit), dmg, crit, counter, notes, dist,
           lethal: dmg >= defender.hp + (defender.statuses.shield || 0) };
}

function applyDamage(state, target, amount, sourceLabel) {
  let remaining = amount;
  if (target.statuses.shield > 0) {
    const absorbed = Math.min(target.statuses.shield, remaining);
    target.statuses.shield -= absorbed;
    remaining -= absorbed;
    if (target.statuses.shield <= 0) delete target.statuses.shield;
    if (absorbed) logEvent(state, '\u{1F6E1} ' + target.name + "'s shield absorbs " + absorbed + '.', 'good');
  }
  target.hp -= remaining;
  spawnFloater(state, target, '-' + amount, '#ff3b30');
  if (target.hp <= 0 && target.alive) {
    target.hp = 0; target.alive = false; target.overwatch = false;
    state.stats.kills += target.team === 'enemy' ? 1 : 0;
    logEvent(state, '\u2620 ' + target.name + ' is defeated' + (sourceLabel ? ' by ' + sourceLabel : '') + '!',
             target.team === 'enemy' ? 'gold' : 'bad');
    sfx('defeat');
    burstParticles(state, target, target.color, 26);
  }
  return remaining;
}

function resolveAttack(state, attacker, defender, powerBonus, label) {
  const fc = forecastAttack(state.board, state.units, attacker, defender, powerBonus);
  const roll = Math.random() * 100;
  sfx(attacker.range > 1 ? 'shoot' : 'swing');
  if (roll > fc.hit) {
    logEvent(state, '\u{1F4A8} ' + attacker.name + ' misses ' + defender.name + ' (' + fc.hit + '% to hit).', 'bad');
    spawnFloater(state, defender, 'MISS', '#ffffff');
    sfx('miss');
    return { hit: false, dmg: 0 };
  }
  const isCrit = Math.random() * 100 < fc.crit;
  const dmg = isCrit ? Math.round(fc.dmg * 1.6) : fc.dmg;
  logEvent(state, (isCrit ? '\u{1F4A5} CRIT! ' : '\u9876 ') + attacker.name + ' hits ' + defender.name +
           ' for ' + dmg + (label ? ' (' + label + ')' : '') + '.', attacker.team === 'hero' ? 'good' : 'bad');
  applyDamage(state, defender, dmg, attacker.name);
  burstParticles(state, defender, isCrit ? '#ffd94d' : '#ff8a5c', isCrit ? 30 : 16);
  if (isCrit) shakeScreen(state, 7);
  // Counterattack if the defender survived and can reach back.
  if (defender.alive && fc.counter && attacker.alive) {
    if (Math.random() * 100 <= fc.counter.hit) {
      logEvent(state, '\u21A9 ' + defender.name + ' counters for ' + fc.counter.dmg + '.', 'bad');
      applyDamage(state, attacker, fc.counter.dmg, defender.name);
    } else {
      logEvent(state, '\u21A9 ' + defender.name + "'s counter misses!", 'good');
      spawnFloater(state, attacker, 'MISS', '#ffffff');
    }
  }
  return { hit: true, dmg, crit: isCrit };
}

function applyStatus(state, target, status, turns) {
  if (!target.alive) return;
  target.statuses[status] = Math.max(target.statuses[status] || 0, turns);
  const info = STATUS_INFO[status];
  logEvent(state, info.icon + ' ' + target.name + ' gains ' + info.label + '.', '');
  spawnFloater(state, target, info.icon + ' ' + info.label, info.color);
}

function tickStatusesAtTurnStart(state, unit) {
  // Damage-over-time ticks, shrine healing, then durations count down.
  const tile = tileAt(state.board, unit.x, unit.y);
  if (tile && tile.terrain.heal && unit.hp < unit.maxHp) {
    const healed = Math.min(tile.terrain.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    logEvent(state, '\u26E9 Shrine restores ' + healed + ' HP to ' + unit.name + '.', 'good');
    spawnFloater(state, unit, '+' + healed, '#2ee66b');
  }
  for (const status of ['burn', 'poison']) {
    if (unit.statuses[status] && unit.alive) {
      const dmg = status === 'burn' ? 3 : 2;
      logEvent(state, STATUS_INFO[status].icon + ' ' + unit.name + ' takes ' + dmg + ' ' + status + ' damage.', 'bad');
      applyDamage(state, unit, dmg, status);
    }
  }
  for (const status of Object.keys(unit.statuses)) {
    if (status === 'shield') continue; // shield is a pool, not a timer
    unit.statuses[status] -= 1;
    if (unit.statuses[status] <= 0) delete unit.statuses[status];
  }
}

function healUnit(state, target, amount, sourceLabel) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  if (target.statuses.poison) delete target.statuses.poison;
  logEvent(state, '\u{1F49A} ' + sourceLabel + ' heals ' + target.name + ' for ' + healed + ' HP.', 'good');
  spawnFloater(state, target, '+' + healed, '#2ee66b');
  burstParticles(state, target, '#7CFC9A', 18);
  sfx('heal');
  return healed;
}
