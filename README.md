# Aurora Banner Tactics

![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)
![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ayangg88/aurora-banner-tactics/reward.svg)

A bright sky-island turn-based tactics game: the Aurora Banner company vs the
Umbral Corsairs. Six heroes with distinct silhouettes and two abilities each,
speed-based initiative, 2 action points per activation, and a damage forecast
(hit %, damage, crit, counter) before every strike.

## Play

Open `game/index.html` in desktop Chrome — fully offline, no build step, no
network. Or serve the folder with any static HTTP server.

- **Mouse:** click blue tiles to move (orange arrow previews the path), red
  tiles to attack, hover enemies for the forecast, then click to confirm.
- **Keyboard:** arrows/WASD move the cursor, Enter confirms, `1`/`2` pick
  abilities, Space waits, `U` undoes a move, `H` help, `M` mute.

## Features

- **4-mission campaign** — rout, seize the aurora beacon, escort/protect the
  healer, and a 2x2 boss whose cannon volley paints red telegraph tiles a
  round before it lands. Story / Normal / Legend difficulty, S-rank results.
- **6 hero classes** — Banner Knight, Sky Archer, Aurora Mage, Dawn Healer,
  Comet Lancer, Ember Alchemist — each with 2 abilities (shield slam, sky
  volley, aurora nova, freeze, haste, comet charge, ember flask, healing mist).
- **7 enemy types** with cover-seeking AI that finishes the wounded and hunts
  your healer.
- **Terrain that matters** — pine forest cover (-25% hit, blocks shots),
  high ground (+10% hit, +2 damage), bridges over the sky-void, healing
  shrines, breakable crates, shallows and stone plazas.
- **Depth** — flanking bonuses, counterattacks, overwatch, undo move, and
  burn / freeze / poison / shield / haste / slow status effects that combine.
- **Feel** — synthesized WebAudio music and SFX, damage numbers, particles,
  screen shake (toggleable), battle log, initiative ribbon with portraits.

## Structure

`game/js/` is split one job per file: `campaign.js` (missions), `units.js`
(roster), `board.js` (terrain + movement), `combat.js` (forecast + resolution),
`turn-order.js` (initiative), `enemy-ai.js`, `render.js` (canvas art),
`audio.js` (synth), `ui.js` (HUD + overlays), `main.js` (input + wiring).

Built for make.fun — referral code `ye9vf8mj`. MIT licensed (see LICENSE).
