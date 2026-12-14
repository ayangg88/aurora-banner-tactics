'use strict';
/* render.js — canvas drawing: fully textured terrain on every tile, large
   distinct unit silhouettes, vivid move/attack overlays that never hide the
   board, path arrows, telegraph hatching, HP bars, floaters and particles. */

const TILE = 60;
let canvasEl = null, ctx = null;

function seededRand(seed) {
  let s = seed || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawTerrainTile(state, tile, timeMs) {
  const x = tile.x * TILE, y = tile.y * TILE;
  const t = tile.terrain, rnd = seededRand(tile.seed);
  // Checkerboard value shift so the grid reads even under overlays.
  const checker = (tile.x + tile.y) % 2 === 0;
  ctx.fillStyle = t.color;
  ctx.fillRect(x, y, TILE, TILE);
  if (!checker) { ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(x, y, TILE, TILE); }
  else { ctx.fillStyle = 'rgba(0,60,20,0.07)'; ctx.fillRect(x, y, TILE, TILE); }

  if (tile.glyph === '.' || tile.glyph === ',') {
    // Grass tufts + flowers on every meadow tile: no empty tiles, ever.
    ctx.strokeStyle = 'rgba(27,110,45,0.75)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const gx = x + 6 + rnd() * 48, gy = y + 14 + rnd() * 40;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 8);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 9); ctx.stroke();
    }
    const petals = tile.glyph === ',' ? 6 : 2;
    const flowerColors = ['#ff5d8f', '#ffd94d', '#ffffff', '#c084fc'];
    for (let i = 0; i < petals; i++) {
      const fx = x + 8 + rnd() * 44, fy = y + 8 + rnd() * 44;
      ctx.fillStyle = flowerColors[Math.floor(rnd() * 4)];
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2;
        ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 3.4, fy + Math.sin(a) * 3.4, 2.8, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, 7); ctx.fill();
    }
  } else if (tile.glyph === 'F') {
    // Three layered pines per forest tile.
    for (const [ox, oy, s] of [[14, 34, 1], [36, 26, 1.25], [46, 44, 0.85]]) {
      const tx = x + ox, ty = y + oy;
      ctx.fillStyle = '#7a4a21'; ctx.fillRect(tx - 3 * s, ty, 6 * s, 12 * s);
      for (let layer = 0; layer < 3; layer++) {
        const w = (30 - layer * 7) * s, top = ty - (14 + layer * 12) * s;
        ctx.fillStyle = ['#1e7a3c', '#279a4b', '#35bd5f'][layer];
        ctx.beginPath(); ctx.moveTo(tx - w / 2, top + 16 * s);
        ctx.lineTo(tx + w / 2, top + 16 * s); ctx.lineTo(tx, top); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(tx, ty - 40 * s, 2.6 * s, 0, 7); ctx.fill();
    }
  } else if (tile.glyph === 'H') {
    // Golden high ground: rock strata + a peak flag.
    ctx.fillStyle = 'rgba(160,105,20,0.35)';
    ctx.beginPath(); ctx.moveTo(x + 4, y + TILE - 6); ctx.lineTo(x + 22, y + 22);
    ctx.lineTo(x + 40, y + TILE - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,0.8)';
    ctx.beginPath(); ctx.moveTo(x + 15, y + 32); ctx.lineTo(x + 22, y + 22);
    ctx.lineTo(x + 29, y + 32); ctx.lineTo(x + 22, y + 28); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,90,15,0.6)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(x + 6 + rnd() * 10, y + 40 + i * 7);
      ctx.lineTo(x + 34 + rnd() * 20, y + 40 + i * 7); ctx.stroke();
    }
    ctx.fillStyle = '#c62828';
    ctx.beginPath(); ctx.moveTo(x + 44, y + 10); ctx.lineTo(x + 56, y + 15); ctx.lineTo(x + 44, y + 20); ctx.fill();
    ctx.strokeStyle = '#6b4a00'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x + 44, y + 8); ctx.lineTo(x + 44, y + 28); ctx.stroke();
  } else if (tile.glyph === '~' || tile.glyph === 'w') {
    // Animated sky-void / shallows with cloud wisps and sparkle.
    const deep = tile.glyph === '~';
    const grad = ctx.createLinearGradient(x, y, x, y + TILE);
    grad.addColorStop(0, deep ? '#4cc9f0' : '#a5e3ff');
    grad.addColorStop(1, deep ? '#4361ee' : '#5ec8f2');
    ctx.fillStyle = grad; ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wy = y + 14 + i * 17 + Math.sin(timeMs / 600 + tile.x + i) * 2;
      ctx.beginPath();
      for (let px = 0; px <= TILE; px += 6)
        ctx.lineTo(x + px, wy + Math.sin(px / 9 + timeMs / 500 + i * 2) * 2.5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 4; i++) {
      const sx = x + 8 + rnd() * 44, sy = y + 8 + rnd() * 44;
      ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, 7); ctx.fill();
    }
    if (deep) { // drifting cloud below the island edge
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(x + 30, y + 48, 24, 9, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 18, y + 42, 14, 8, 0, 0, 7); ctx.fill();
    }
  } else if (tile.glyph === '=') {
    // Wooden bridge planks with rope rails.
    ctx.fillStyle = '#38b6e8'; ctx.fillRect(x, y, TILE, TILE);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#c98a4b' : '#b57a3e';
      ctx.fillRect(x + 3, y + 4 + i * 14, TILE - 6, 11);
      ctx.strokeStyle = 'rgba(90,55,15,0.7)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 3, y + 4 + i * 14, TILE - 6, 11);
    }
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 4, y + 2); ctx.lineTo(x + 4, y + TILE - 2);
    ctx.moveTo(x + TILE - 4, y + 2); ctx.lineTo(x + TILE - 4, y + TILE - 2); ctx.stroke();
  } else if (tile.glyph === ':') {
    // Stone plaza slabs with grout + moss corners.
    ctx.strokeStyle = 'rgba(140,120,80,0.8)'; ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y + 3, 25, 25); ctx.strokeRect(x + 31, y + 3, 26, 25);
    ctx.strokeRect(x + 3, y + 31, 25, 26); ctx.strokeRect(x + 31, y + 31, 26, 26);
    ctx.fillStyle = 'rgba(90,160,80,0.55)';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + rnd() * TILE, y + rnd() * TILE, 3, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x + 6, y + 6, 19, 5);
  } else if (tile.glyph === 'S') {
    // Healing shrine: stone arch, glowing crystal, flower ring.
    ctx.fillStyle = '#a8e063'; ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath(); ctx.ellipse(x + 30, y + 50, 22, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#9aa7bd';
    ctx.fillRect(x + 14, y + 20, 7, 28); ctx.fillRect(x + 39, y + 20, 7, 28);
    ctx.fillRect(x + 11, y + 13, 38, 8);
    const pulse = 1 + Math.sin(timeMs / 350) * 0.12;
    ctx.save(); ctx.translate(x + 30, y + 36); ctx.scale(pulse, pulse);
    ctx.fillStyle = '#2ee66b';
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 0); ctx.lineTo(0, 13); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8ffe9';
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#0b7a55'; ctx.fillText('\u271A', x + 30, y + 12);
  } else if (tile.glyph === '*') {
    // Aurora beacon: violet crystal spire with light beam.
    ctx.fillStyle = '#e9e2ff'; ctx.fillRect(x, y, TILE, TILE);
    const beam = ctx.createLinearGradient(x, y - 40, x, y + TILE);
    beam.addColorStop(0, 'rgba(160,120,255,0)');
    beam.addColorStop(1, 'rgba(160,120,255,0.55)');
    ctx.fillStyle = beam; ctx.fillRect(x + 22, y, 16, TILE);
    ctx.fillStyle = '#8b5cf6';
    ctx.beginPath(); ctx.moveTo(x + 30, y + 6); ctx.lineTo(x + 42, y + 40);
    ctx.lineTo(x + 30, y + 52); ctx.lineTo(x + 18, y + 40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d6bcfa';
    ctx.beginPath(); ctx.moveTo(x + 30, y + 6); ctx.lineTo(x + 42, y + 40); ctx.lineTo(x + 30, y + 40); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6d3fb8'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(x + 30, y + 52, 20, 6, 0, 0, 7); ctx.stroke();
  } else if (tile.glyph === 'C') {
    ctx.fillStyle = '#a8e063'; ctx.fillRect(x, y, TILE, TILE);
    if (tile.crateHp > 0) {
      // Destructible supply crate with cross braces + HP pips.
      ctx.fillStyle = '#d9a05b'; roundRectPath(ctx, x + 9, y + 12, 42, 40, 4); ctx.fill();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 9, y + 12); ctx.lineTo(x + 51, y + 52);
      ctx.moveTo(x + 51, y + 12); ctx.lineTo(x + 9, y + 52); ctx.stroke();
      ctx.fillStyle = '#fff3b0'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('\u{1F4E6}', x + 30, y + 11);
      ctx.fillStyle = '#5a3a00';
      for (let i = 0; i < Math.ceil(tile.crateHp / 4); i++)
        ctx.fillRect(x + 20 + i * 11, y + 54, 9, 4);
    } else {
      ctx.fillStyle = '#b57a3e';
      for (let i = 0; i < 5; i++) ctx.fillRect(x + 8 + rnd() * 36, y + 20 + rnd() * 28, 14, 5);
    }
  } else if (tile.glyph === 'R') {
    ctx.fillStyle = '#a8e063'; ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#9aa7bd';
    ctx.beginPath(); ctx.moveTo(x + 8, y + 52); ctx.lineTo(x + 18, y + 20); ctx.lineTo(x + 34, y + 10);
    ctx.lineTo(x + 50, y + 30); ctx.lineTo(x + 52, y + 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c3cede';
    ctx.beginPath(); ctx.moveTo(x + 18, y + 20); ctx.lineTo(x + 34, y + 10); ctx.lineTo(x + 36, y + 34);
    ctx.lineTo(x + 22, y + 40); ctx.closePath(); ctx.fill();
  }
  // Crisp grid edge on every tile.
  ctx.strokeStyle = 'rgba(23,50,90,0.28)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.75, y + 0.75, TILE - 1.5, TILE - 1.5);
}

function drawOverlays(state, timeMs) {
  const pulse = 0.5 + Math.sin(timeMs / 260) * 0.5;
  // Boss telegraph: red hatched tiles with warning marks.
  for (const t of state.telegraph) {
    const x = t.x * TILE, y = t.y * TILE;
    ctx.fillStyle = 'rgba(255,45,30,' + (0.34 + pulse * 0.18) + ')';
    ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = '#ff2d1e'; ctx.lineWidth = 4;
    ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + TILE - 10); ctx.lineTo(x + TILE - 10, y + 10);
    ctx.moveTo(x + 10, y + 10); ctx.lineTo(x + TILE - 10, y + TILE - 10); ctx.stroke();
    ctx.font = '900 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#a30000'; ctx.lineWidth = 4;
    ctx.strokeText('!', x + TILE / 2, y + 24); ctx.fillText('!', x + TILE / 2, y + 24);
  }
  // Move range: vivid blue tiles, white centre dot, strong border. Board stays visible.
  if (state.moveTiles) {
    for (const tile of state.moveTiles.values()) {
      const x = tile.x * TILE, y = tile.y * TILE;
      ctx.fillStyle = 'rgba(20,110,255,0.30)';
      roundRectPath(ctx, x + 3, y + 3, TILE - 6, TILE - 6, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(10,70,220,0.95)'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x + TILE / 2, y + TILE / 2, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#0a46dc'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // Attack / ability range: red hatched border, translucent centre.
  if (state.rangeTiles) {
    for (const key of state.rangeTiles) {
      const [tx, ty] = key.split(',').map(Number);
      const x = tx * TILE, y = ty * TILE;
      ctx.fillStyle = 'rgba(255,60,40,0.20)';
      ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#e02020'; ctx.lineWidth = 3;
      ctx.setLineDash([8, 5]); ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6); ctx.setLineDash([]);
    }
  }
  // Area-ability footprint preview.
  if (state.areaPreview) {
    for (const t of state.areaPreview) {
      const x = t.x * TILE, y = t.y * TILE;
      ctx.fillStyle = 'rgba(255,170,0,0.45)';
      roundRectPath(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 8); ctx.fill();
      ctx.strokeStyle = '#ff8a00'; ctx.lineWidth = 3.5; ctx.stroke();
    }
  }
  // Bold path arrows from the unit to the hovered destination.
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => {
      const px = p.x * TILE + TILE / 2, py = p.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.strokeStyle = '#ff8a00'; ctx.lineWidth = 5; ctx.stroke();
    const last = state.pathPreview[state.pathPreview.length - 1];
    const prev = state.pathPreview[state.pathPreview.length - 2];
    const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
    const hx = last.x * TILE + TILE / 2, hy = last.y * TILE + TILE / 2;
    ctx.fillStyle = '#ff8a00'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(ang) * 16, hy + Math.sin(ang) * 16);
    ctx.lineTo(hx + Math.cos(ang + 2.5) * 13, hy + Math.sin(ang + 2.5) * 13);
    ctx.lineTo(hx + Math.cos(ang - 2.5) * 13, hy + Math.sin(ang - 2.5) * 13);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Hover + keyboard cursor.
  const cursor = state.hoverTile || state.cursorTile;
  if (cursor) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
    roundRectPath(ctx, cursor.x * TILE + 2, cursor.y * TILE + 2, TILE - 4, TILE - 4, 8); ctx.stroke();
    ctx.strokeStyle = '#ffb400'; ctx.lineWidth = 2.5; ctx.stroke();
  }
}

function drawUnitFigure(unit, cx, cy, scale, timeMs, facing) {
  // Large silhouette (about 75% of a tile), each class drawn differently.
  const s = scale, bob = Math.sin(timeMs / 420 + unit.x * 1.7 + unit.y) * 1.6 * s;
  ctx.save(); ctx.translate(cx, cy + bob); ctx.scale(facing * s, s);
  // Soft shadow + team ring.
  ctx.fillStyle = 'rgba(10,40,30,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 24, 20, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.team === 'hero' ? '#0a6cff' : '#e02020';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.ellipse(0, 24, 21, 7, 0, 0, 7); ctx.stroke();
  const body = unit.color, trim = unit.trim;
  const skin = unit.team === 'hero' ? '#ffd9b3' : '#c9b8a8';
  const robe = (wTop, wBot, top, bot, color) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-wTop, top); ctx.lineTo(wTop, top);
    ctx.lineTo(wBot, bot); ctx.lineTo(-wBot, bot); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(10,20,50,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  };
  const head = (r, cyOff) => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, cyOff, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(10,20,50,0.5)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#17233f';
    ctx.beginPath(); ctx.arc(3.5, cyOff - 1, 1.7, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(-3.5, cyOff - 1, 1.7, 0, 7); ctx.fill();
  };
  if (unit.shape === 'knight') {
    robe(11, 15, -6, 24, body); head(9, -14);
    ctx.fillStyle = '#dbe7f5'; // helmet dome + golden plume
    ctx.beginPath(); ctx.arc(0, -16, 10, Math.PI, 0); ctx.fill();
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.ellipse(-3, -29, 10, 5, -0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#2563eb'; // big kite shield with banner star
    ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(26, -6); ctx.lineTo(24, 14);
    ctx.lineTo(16, 24); ctx.lineTo(9, 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = trim; ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('\u2605', 17, 8);
    ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 4; ctx.lineCap = 'round'; // sword
    ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(-24, -16); ctx.stroke();
  } else if (unit.shape === 'archer') {
    robe(9, 13, -6, 24, body); head(8.5, -14);
    ctx.fillStyle = '#0b6e3e'; // hood
    ctx.beginPath(); ctx.arc(0, -15, 10.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-10, -15); ctx.lineTo(0, -30); ctx.lineTo(10, -15); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4; // tall bow
    ctx.beginPath(); ctx.arc(14, -2, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(20, -20); ctx.lineTo(8, -2); ctx.lineTo(20, 16); ctx.stroke();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5; // nocked arrow
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(24, -2); ctx.stroke();
    ctx.fillStyle = '#7a4a21'; ctx.fillRect(-16, -12, 7, 18); // quiver
  } else if (unit.shape === 'mage') {
    robe(8, 17, -4, 24, body); head(8.5, -12);
    ctx.fillStyle = '#5b21b6'; // tall pointed hat with star
    ctx.beginPath(); ctx.moveTo(-13, -16); ctx.lineTo(13, -16); ctx.lineTo(3, -42); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffd94d'; ctx.font = '900 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('\u2605', 1, -24);
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4; ctx.lineCap = 'round'; // staff
    ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(19, -22); ctx.stroke();
    const glow = 0.7 + Math.sin(timeMs / 300) * 0.3;
    ctx.fillStyle = 'rgba(127,231,220,' + glow + ')';
    ctx.beginPath(); ctx.arc(19, -27, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(19, -27, 3, 0, 7); ctx.fill();
  } else if (unit.shape === 'healer') {
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; // dawn wings
    for (const dir of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(dir * 6, -8);
      ctx.quadraticCurveTo(dir * 30, -30, dir * 32, -6);
      ctx.quadraticCurveTo(dir * 20, -12, dir * 22, 4);
      ctx.quadraticCurveTo(dir * 12, -2, dir * 7, 8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.stroke();
    }
    robe(9, 15, -6, 24, '#fff7e0'); head(8.5, -14);
    ctx.fillStyle = '#f59e0b'; // hair + halo
    ctx.beginPath(); ctx.arc(0, -17, 9, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, -29, 9, 3.4, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#e02020'; ctx.font = '900 17px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('\u271A', 0, 12);
    ctx.strokeStyle = '#c99327'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14, 20); ctx.lineTo(17, -16); ctx.stroke();
    ctx.fillStyle = '#2ee66b'; ctx.beginPath(); ctx.arc(17, -20, 5, 0, 7); ctx.fill();
  } else if (unit.shape === 'lancer') {
    robe(9, 13, -6, 24, body); head(8.5, -14);
    ctx.fillStyle = '#be185d'; // swept crest helmet
    ctx.beginPath(); ctx.arc(0, -16, 10, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-8, -26, 13, 4.5, -0.35, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; // long spear
    ctx.beginPath(); ctx.moveTo(-16, 18); ctx.lineTo(26, -30); ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.moveTo(26, -30); ctx.lineTo(19, -24); ctx.lineTo(28, -21); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; // pennant
    ctx.beginPath(); ctx.moveTo(20, -23); ctx.lineTo(6, -18); ctx.lineTo(19, -15); ctx.closePath(); ctx.fill();
  } else if (unit.shape === 'alchemist') {
    ctx.fillStyle = '#92400e'; roundRectPath(ctx, -20, -14, 13, 30, 5); ctx.fill(); // backpack
    ctx.fillStyle = '#2ee66b'; ctx.beginPath(); ctx.arc(-14, -18, 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(-19, -10, 4, 0, 7); ctx.fill();
    robe(10, 14, -6, 24, body); head(8.5, -14);
    ctx.fillStyle = '#7c2d12'; // cap + goggles
    ctx.beginPath(); ctx.arc(0, -17, 9.5, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#17233f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-4, -14, 3.6, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(4, -14, 3.6, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ff7a3c'; // raised ember flask
    ctx.beginPath(); ctx.arc(18, -12, 8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7a1e08'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(16, -15, 3, 0, 7); ctx.fill();
    ctx.fillRect(15, -24, 6, 6);
  } else if (unit.shape === 'boss') {
    robe(20, 30, -12, 46, body); head(15, -26);
    ctx.fillStyle = '#2b0606'; // horned captain helm
    ctx.beginPath(); ctx.arc(0, -30, 17, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 4; ctx.stroke();
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(dir * 14, -36);
      ctx.quadraticCurveTo(dir * 34, -46, dir * 36, -24); ctx.stroke();
    }
    ctx.fillStyle = trim; ctx.font = '900 24px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('\u2620', 0, 14);
    ctx.strokeStyle = '#dbe7f5'; ctx.lineWidth = 6; ctx.lineCap = 'round'; // great cutlass
    ctx.beginPath(); ctx.moveTo(24, 6); ctx.lineTo(48, -34); ctx.stroke();
    ctx.fillStyle = '#450a0a'; roundRectPath(ctx, -46, -14, 24, 40, 6); ctx.fill(); // tower shield
    ctx.strokeStyle = trim; ctx.lineWidth = 3.5; ctx.stroke();
  } else if (unit.shape === 'brute') {
    robe(16, 20, -8, 25, body); head(10, -17);
    ctx.fillStyle = '#1f2937';
    ctx.beginPath(); ctx.arc(0, -20, 11, Math.PI, 0); ctx.fill();
    for (const dir of [-1, 1]) { // shoulder spikes
      ctx.fillStyle = '#d1d5db';
      ctx.beginPath(); ctx.moveTo(dir * 13, -10); ctx.lineTo(dir * 24, -22); ctx.lineTo(dir * 20, -4); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round'; // anchor club
    ctx.beginPath(); ctx.moveTo(16, 4); ctx.lineTo(28, -20); ctx.stroke();
    ctx.fillStyle = '#6b7a94'; ctx.beginPath(); ctx.arc(29, -23, 8, 0, 7); ctx.fill();
  } else if (unit.shape === 'hexer') {
    robe(8, 17, -4, 24, body); head(8.5, -12);
    ctx.fillStyle = '#3b0764'; // crooked hat
    ctx.beginPath(); ctx.moveTo(-13, -16); ctx.lineTo(13, -16); ctx.lineTo(-4, -40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8b4fe'; ctx.font = '900 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('\u263E', -1, -22);
    ctx.strokeStyle = '#4a2c14'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(15, 22); ctx.lineTo(18, -20); ctx.stroke();
    ctx.fillStyle = '#a855f7'; ctx.beginPath(); ctx.arc(18, -25, 6.5, 0, 7); ctx.fill();
  } else if (unit.shape === 'crossbow') {
    robe(9, 13, -6, 24, body); head(8.5, -14);
    ctx.fillStyle = '#431407'; ctx.beginPath(); ctx.arc(0, -16, 10, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4.5; ctx.lineCap = 'round'; // crossbow
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(26, -2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(22, -14); ctx.lineTo(22, 10); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(22, -14); ctx.lineTo(10, -2); ctx.lineTo(22, 10); ctx.stroke();
  } else if (unit.shape === 'skitter') {
    robe(8, 11, -4, 20, body); head(8, -11);
    ctx.fillStyle = '#134e4a'; // bandana tails
    ctx.beginPath(); ctx.arc(0, -14, 9.5, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-9, -13); ctx.lineTo(-20, -4); ctx.lineTo(-8, -5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; // twin daggers
    ctx.beginPath(); ctx.moveTo(10, 2); ctx.lineTo(22, -10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 4); ctx.lineTo(-20, -6); ctx.stroke();
  } else { // raider / warden
    robe(10, 14, -6, 24, body); head(8.5, -14);
    ctx.fillStyle = unit.shape === 'warden' ? '#172554' : '#7f1d1d';
    ctx.beginPath(); ctx.arc(0, -16, 10, Math.PI, 0); ctx.fill();
    for (const dir of [-1, 1]) { // small horns
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(dir * 8, -20); ctx.quadraticCurveTo(dir * 16, -26, dir * 15, -16); ctx.stroke();
    }
    ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = 4; ctx.lineCap = 'round'; // cutlass
    ctx.beginPath(); ctx.moveTo(11, 4); ctx.quadraticCurveTo(24, -4, 22, -18); ctx.stroke();
    if (unit.shape === 'warden') {
      ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 3; // chain
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-24, 10, -14, 20); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

function drawUnitBadges(state, unit, timeMs) {
  const w = unit.size * TILE;
  const x = unit.x * TILE, y = unit.y * TILE;
  const isActive = currentUnit(state) === unit;
  const isSelected = state.selected === unit;
  if (isActive || isSelected) {
    const pulse = 0.6 + Math.sin(timeMs / 220) * 0.4;
    ctx.strokeStyle = isActive ? 'rgba(255,180,0,' + pulse + ')' : 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 4.5;
    roundRectPath(ctx, x + 2, y + 2, w - 4, w - 4, 12); ctx.stroke();
    if (isActive) { // bouncing arrow over the acting unit
      const ay = y - 8 + Math.sin(timeMs / 200) * 3;
      ctx.fillStyle = '#ffb400'; ctx.strokeStyle = '#7a5200'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + w / 2 - 10, ay - 12); ctx.lineTo(x + w / 2 + 10, ay - 12);
      ctx.lineTo(x + w / 2, ay); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  // Name plate (heroes) / type plate (enemies) — readable when shrunk.
  ctx.font = '900 12.5px "Segoe UI",sans-serif'; ctx.textAlign = 'center';
  const label = unit.team === 'hero' ? unit.name : unit.title.replace('Corsair ', '').replace('CAPTAIN ', '');
  const tw = ctx.measureText(label).width + 12;
  ctx.fillStyle = unit.team === 'hero' ? 'rgba(10,70,180,0.92)' : 'rgba(160,25,15,0.92)';
  roundRectPath(ctx, x + w / 2 - tw / 2, y + w - 17, tw, 16, 7); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, x + w / 2, y + w - 4.5);
  // HP bar with numeric HP.
  const barW = w - 10, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(20,10,20,0.85)';
  roundRectPath(ctx, x + 5, y + 3, barW, 11, 5); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#2ee66b' : frac > 0.25 ? '#ffb03c' : '#ff3b30';
  if (frac > 0) { roundRectPath(ctx, x + 6.5, y + 4.5, (barW - 3) * frac, 8, 4); ctx.fill(); }
  ctx.font = '900 10px sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 2.5;
  const hpLabel = unit.hp + '/' + unit.maxHp;
  ctx.strokeText(hpLabel, x + w / 2, y + 12.5); ctx.fillText(hpLabel, x + w / 2, y + 12.5);
  // AP pips for the acting hero.
  if (isActive && unit.team === 'hero') {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < unit.ap ? '#ffd94d' : 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(x + 12 + i * 15, y + 24, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#7a5200'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  // Status icons row.
  const statuses = Object.keys(unit.statuses);
  statuses.forEach((status, i) => {
    const sx = x + w - 13 - i * 19, sy = y + 24;
    ctx.fillStyle = STATUS_INFO[status].color;
    ctx.beginPath(); ctx.arc(sx, sy, 9, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = '11px sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(STATUS_INFO[status].icon, sx, sy + 4);
  });
  if (unit.overwatch) {
    ctx.font = '900 15px sans-serif'; ctx.fillStyle = '#0a46dc';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.strokeText('\u{1F441}', x + 13, y + w - 22);
    ctx.fillText('\u{1F441}', x + 13, y + w - 22);
  }
}

function spawnFloater(state, unit, text, color) {
  state.floaters.push({ x: unit.x * TILE + unit.size * TILE / 2, y: unit.y * TILE + 8,
                        text, color, born: performance.now() });
}
function burstParticles(state, unit, color, count) {
  burstParticlesAt(state, unit.x + (unit.size - 1) / 2, unit.y + (unit.size - 1) / 2, color, count);
}
function burstParticlesAt(state, tileX, tileY, color, count) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2, speed = 0.6 + Math.random() * 2.4;
    state.particles.push({
      x: tileX * TILE + TILE / 2, y: tileY * TILE + TILE / 2,
      vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed - 1.2,
      life: 1, color, size: 2.5 + Math.random() * 4,
    });
  }
}
function shakeScreen(state, amount) {
  if (state.shakeOn) state.shake = Math.max(state.shake, amount);
}

function drawBoard(state, timeMs) {
  if (!ctx) return;
  const width = state.board.width * TILE, height = state.board.height * TILE;
  ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  ctx.save();
  if (state.shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    state.shake *= 0.82;
  }
  for (const row of state.board.tiles) for (const tile of row) drawTerrainTile(state, tile, timeMs);
  drawOverlays(state, timeMs);
  // Units sorted by row so lower units overlap upper ones naturally.
  const sorted = state.units.filter(u => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const cx = unit.x * TILE + unit.size * TILE / 2;
    const cy = unit.y * TILE + unit.size * TILE / 2 + 2;
    drawUnitFigure(unit, cx, cy, unit.size > 1 ? 1.62 : 1.14, timeMs, unit.team === 'hero' ? 1 : -1);
  }
  for (const unit of sorted) drawUnitBadges(state, unit, timeMs);
  // Particles.
  state.particles = state.particles.filter(p => p.life > 0);
  for (const p of state.particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.09; p.life -= 0.028;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floating combat text.
  const now = performance.now();
  state.floaters = state.floaters.filter(f => now - f.born < 1300);
  for (const f of state.floaters) {
    const age = (now - f.born) / 1300;
    ctx.font = '900 23px "Segoe UI",sans-serif'; ctx.textAlign = 'center';
    ctx.globalAlpha = 1 - age * age;
    ctx.strokeStyle = 'rgba(10,20,50,0.9)'; ctx.lineWidth = 5;
    const fy = f.y - age * 44;
    ctx.strokeText(f.text, f.x, fy);
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, fy);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
