// 2.5D Top-Down Cozy Vector Renderer for Wobbly Mart
// Scalar roundRect radii & zero external assets for 100% browser compatibility.

import { WORLD_W, WORLD_H, getCarryCapacity } from './simulation.js';
import { ITEMS, getChefSkin } from './stages.js';

export function computeViewport(canvasW, canvasH) {
  const scale = Math.min(canvasW / WORLD_W, canvasH / WORLD_H);
  const offsetX = (canvasW - WORLD_W * scale) * 0.5;
  const offsetY = (canvasH - WORLD_H * scale) * 0.5;
  return { scale, offsetX, offsetY };
}

export function renderMart(ctx, canvasW, canvasH, state, save) {
  const stage = state.stage;
  const vp = computeViewport(canvasW, canvasH);

  ctx.save();

  // 1. Edge-to-Edge Surround Backdrop (Grass / Ocean Waves / Snow / Night Sky)
  ctx.fillStyle = stage.bgOuter;
  ctx.fillRect(0, 0, canvasW, canvasH);
  drawAmbientSurround(ctx, canvasW, canvasH, state.time, stage.id);

  // 2. Enter 1280x720 Logical Stage + Screen Shake
  const sx = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 12 : 0;
  const sy = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 12 : 0;
  ctx.translate(vp.offsetX + sx * vp.scale, vp.offsetY + sy * vp.scale);
  ctx.scale(vp.scale, vp.scale);

  // 3. Restaurant Patio Deck & Checkerboard Tiles
  drawPatioFloor(ctx, stage, state.rushTimer > 0, state.time);

  // 4. Special Floor Zones (Turbo Mats / Ice Rink)
  for (const z of stage.zones || []) {
    drawZone(ctx, z, state.time);
  }

  // 5. Teleport Portals (Sky Castle)
  for (const pr of stage.portals || []) {
    drawPortalPad(ctx, pr.x1, pr.y1, '#c084fc', state.time);
    drawPortalPad(ctx, pr.x2, pr.y2, '#38bdf8', state.time + 1.4);
  }

  // 6. Recycle / Swap Bin
  if (stage.trash) {
    drawTrashBin(ctx, stage.trash.x, stage.trash.y);
  }

  // 7. Physical Floor Upgrade Pads (only visible when prerequisite met & not yet unlocked)
  for (const pad of state.pads) {
    if (pad.unlocked) continue;
    if (pad.requires && !state.unlockedSet.has(pad.requires)) continue;
    drawUpgradePad(ctx, pad, state.time);
  }

  // 8. Smart Onboarding Floor Guide Arrow (guides new player dynamically!)
  drawSmartGuideLine(ctx, state, state.time);

  // 9. Kitchen Stations
  for (const st of state.stations) {
    if (!st.unlocked) continue;
    drawStation(ctx, st, state.time);
  }

  // 10. Customer Tables & Cash Piles
  for (const tb of state.tables) {
    if (!tb.unlocked) continue;
    drawTableAndCustomer(ctx, tb, state.time);
  }

  // 11. Loose Jackpot Coins
  for (const lc of state.looseCoins) {
    drawCoinToken(ctx, lc.x, lc.y, state.time);
  }

  // 12. Depth-Sorted Entities (Chefs, Helpers & Raccoon Bandit sorted by Y!)
  const entities = [
    ...state.players.map((p) => ({ kind: 'chef', y: p.y, ref: p })),
    ...state.helpers.map((h) => ({ kind: 'chef', y: h.y, ref: h }))
  ];
  if (state.bandit) {
    entities.push({ kind: 'bandit', y: state.bandit.y, ref: state.bandit });
  }
  entities.sort((a, b) => a.y - b.y);

  for (const ent of entities) {
    if (ent.kind === 'chef') {
      drawChefWithStack(
        ctx,
        ent.ref,
        save,
        state.time,
        state.players.length > 1 || ent.ref.isHelper
      );
    } else {
      drawBandit(ctx, ent.ref, state.time);
    }
  }

  // 13. Particles & Floating Cash Popups
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / (pt.maxLife || 0.5));
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, pop.life * 1.6);
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color || '#fde047';
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Subtle subtitle tip banner
  if (stage.subtitle && state.time < 14) {
    drawBottomTip(ctx, stage.subtitle, state.time);
  }

  ctx.restore();
}

function drawAmbientSurround(ctx, w, h, t, stageId) {
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 9; i++) {
    const x = ((i * 210 + t * (16 + (i % 3) * 5)) % (w + 180)) - 90;
    const y = ((i * 137) % Math.max(200, h));
    if (stageId === 1) {
      // Rippling harbor waves
      ctx.beginPath();
      ctx.roundRect(x, y, 75, 10, 5);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 16 + (i % 3) * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPatioFloor(ctx, stage, isRush, time) {
  const x = 44;
  const y = 70;
  const w = WORLD_W - 88;
  const h = WORLD_H - 104;

  // 2.5D Deck Thickness Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 12, w, h, 34);
  ctx.fill();

  // Base Patio
  ctx.fillStyle = stage.floorTileA;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 32);
  ctx.fill();

  // Subtle Checkerboard Tiles clipped inside patio
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 6, w - 12, h - 12, 26);
  ctx.clip();
  ctx.fillStyle = stage.floorTileB;
  const tile = 64;
  for (let gx = x; gx < x + w; gx += tile) {
    for (let gy = y; gy < y + h; gy += tile) {
      if ((Math.floor((gx - x) / tile) + Math.floor((gy - y) / tile)) % 2 === 0) {
        ctx.fillRect(gx, gy, tile, tile);
      }
    }
  }
  ctx.restore();

  // Patio Border (glows golden during Rush Hour!)
  ctx.strokeStyle = isRush
    ? `hsl(${(time * 180) % 360}, 90%, 55%)`
    : stage.borderStroke;
  ctx.lineWidth = isRush ? 9 : 7;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 32);
  ctx.stroke();
}

function drawZone(ctx, z, time) {
  ctx.save();
  if (z.kind === 'ice') {
    ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(z.x, z.y, z.w, z.h, 24);
    ctx.fill();
    ctx.stroke();

    // Ice shine streaks
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(z.x + 35, z.y + 50);
    ctx.lineTo(z.x + 95, z.y + 20);
    ctx.moveTo(z.x + z.w - 95, z.y + z.h - 25);
    ctx.lineTo(z.x + z.w - 35, z.y + z.h - 55);
    ctx.stroke();
  } else {
    // Turbo Boost Mat
    ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(z.x, z.y, z.w, z.h, 18);
    ctx.fill();
    ctx.stroke();

    // Animated chevrons
    const shift = (time * 90) % 44;
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.65)';
    ctx.lineWidth = 4;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(z.x + 4, z.y + 4, z.w - 8, z.h - 8, 14);
    ctx.clip();
    for (let cx = z.x - 40 + shift; cx < z.x + z.w + 30; cx += 44) {
      ctx.beginPath();
      ctx.moveTo(cx - 8, z.y + 16);
      ctx.lineTo(cx + 10, z.y + z.h * 0.5);
      ctx.lineTo(cx - 8, z.y + z.h - 16);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (z.label) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(z.label, z.x + z.w * 0.5, z.y + z.h - 10);
  }
  ctx.restore();
}

function drawPortalPad(ctx, x, y, color, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(15,23,42,0.18)';
  ctx.beginPath();
  ctx.arc(0, 4, 30, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 2; i++) {
    ctx.save();
    ctx.rotate(time * (2.4 - i) * (i === 0 ? 1 : -1));
    ctx.strokeStyle = i === 0 ? color : '#ffffff';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26 - i * 6, 19 - i * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawTrashBin(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(15,23,42,0.2)';
  ctx.beginPath();
  ctx.arc(2, 5, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#64748b';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = '20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♻️', 0, 1);
  ctx.restore();
}

function drawUpgradePad(ctx, pad, time) {
  const w = 118;
  const h = 76;
  const x = pad.x - w * 0.5;
  const y = pad.y - h * 0.5;
  const ratio = Math.min(1, pad.paid / Math.max(1, pad.cost));
  const pulse = 1 + Math.sin(time * 5) * 0.03;

  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.scale(pulse, pulse);
  ctx.translate(-pad.x, -pad.y);

  // Pad base
  ctx.fillStyle = pad.targetType === 'nextStage' ? '#fef08a' : '#dcfce7';
  ctx.strokeStyle = pad.targetType === 'nextStage' ? '#ca8a04' : '#16a34a';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  // Progress Fill Bar inside bottom of pad
  if (ratio > 0) {
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.roundRect(x + 6, y + h - 16, (w - 12) * ratio, 10, 5);
    ctx.fill();
  }

  // Label & Remaining Price
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 12.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(pad.label, pad.x, pad.y - 9);

  const rem = Math.max(0, pad.cost - pad.paid);
  ctx.fillStyle = '#15803d';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillText(`$${rem}`, pad.x, pad.y + 14);
  ctx.restore();
}

function drawStation(ctx, st, time) {
  const item = ITEMS[st.itemId];
  const pop = 1 + (st.popAnim || 0) * 0.1;

  ctx.save();
  ctx.translate(st.x, st.y);
  ctx.scale(pop, pop);

  // 2.5D Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.roundRect(-56, -40, 118, 92, 20);
  ctx.fill();

  // Kitchen Counter Block
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(-58, -44, 116, 88, 18);
  ctx.fill();
  ctx.stroke();

  // Colored Counter Top Strip
  ctx.fillStyle = item.color;
  ctx.beginPath();
  ctx.roundRect(-54, -40, 108, 26, 12);
  ctx.fill();

  // Big Icon Badge on Left
  ctx.font = '26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.icon, -28, 8);

  // Cooking Radial Ring
  const prog = st.readyCount >= st.maxReady ? 1 : st.cookProgress / st.cookTime;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(-28, 8, 21, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(-28, 8, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
  ctx.stroke();

  // Ready Food Stack on Right Side of Counter!
  for (let i = 0; i < st.readyCount; i++) {
    const py = 18 - i * 8;
    drawFoodPlate(ctx, 24, py, item, 0.85);
  }

  // Station title
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 11px system-ui, sans-serif';
  ctx.fillText(st.label.toUpperCase(), 0, -27);

  ctx.restore();
}

function drawTableAndCustomer(ctx, tb, time) {
  ctx.save();

  // Cash Pile spot next to table!
  if (tb.cashPile > 0) {
    const bills = Math.min(6, Math.ceil(tb.cashPile / 15));
    for (let i = 0; i < bills; i++) {
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tb.cashX - 18, tb.cashY + 6 - i * 5, 36, 18, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#052e16';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`$${tb.cashPile}`, tb.cashX, tb.cashY - bills * 5);
  }

  // Table Shadow
  ctx.fillStyle = 'rgba(15,23,42,0.22)';
  ctx.beginPath();
  ctx.arc(tb.x + 3, tb.y + 7, 44, 0, Math.PI * 2);
  ctx.fill();

  // Table Top (Gold trim for VIP!)
  ctx.fillStyle = tb.isVip ? '#fef08a' : '#ffffff';
  ctx.strokeStyle = tb.isVip ? '#b45309' : '#334155';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(tb.x, tb.y, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tablecloth inner circle
  ctx.fillStyle = tb.isVip ? '#fde047' : '#f1f5f9';
  ctx.beginPath();
  ctx.arc(tb.x, tb.y, 29, 0, Math.PI * 2);
  ctx.fill();

  // Seated Customer & Order Speech Bubble
  if (tb.customer) {
    const c = tb.customer;
    const item = ITEMS[c.itemId];
    const slideOffset = (1 - c.enterProgress) * 55;
    const cx = tb.x + 48 + slideOffset;
    const cy = tb.y;
    const bounce = Math.sin(time * 5) * 2 + (c.happyAnim || 0) * -8;

    // Customer Chair / Seat Circle
    ctx.fillStyle = c.isVip ? '#f59e0b' : '#38bdf8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy + bounce, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '23px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.avatar, cx, cy + bounce + 1);

    // Speech Bubble Want Tag above table!
    const bx = tb.x;
    const by = tb.y - 54;
    ctx.fillStyle = c.isVip ? '#fef3c7' : '#ffffff';
    ctx.strokeStyle = c.isVip ? '#d97706' : '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx - 42, by - 20, 84, 38, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText(`${c.needed}× ${item.icon}`, bx, by);
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tb.label.toUpperCase(), tb.x, tb.y);
  }

  ctx.restore();
}

export function drawChefWithStack(ctx, chef, save, time, showTag = false) {
  const skin = getChefSkin(chef.skinId);
  const walkBob = Math.abs(Math.sin(chef.bobPhase)) * 4;

  ctx.save();
  ctx.translate(chef.x, chef.y);

  // Ground Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 18, chef.r * 0.95, chef.r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body Group
  ctx.save();
  ctx.translate(0, -walkBob);

  // Cute round ears
  ctx.fillStyle = skin.accent;
  ctx.beginPath();
  ctx.arc(-chef.r * 0.68, -chef.r * 0.62, 8, 0, Math.PI * 2);
  ctx.arc(chef.r * 0.68, -chef.r * 0.62, 8, 0, Math.PI * 2);
  ctx.fill();

  // Main Chubby Body
  ctx.fillStyle = skin.body;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, chef.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Chef Apron band
  ctx.fillStyle = skin.apron;
  ctx.beginPath();
  ctx.arc(0, 4, chef.r * 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.fill();

  // Cute Eyes looking in facing direction
  const ex = chef.facingX * 4;
  const ey = chef.facingY * 2.5 - 3;
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-7 + ex, ey, 3.2, 0, Math.PI * 2);
  ctx.arc(7 + ex, ey, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(244, 63, 94, 0.38)';
  ctx.beginPath();
  ctx.arc(-12 + ex * 0.6, ey + 5, 3.5, 0, Math.PI * 2);
  ctx.arc(12 + ex * 0.6, ey + 5, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Equipped Chef Hat
  if (chef.hatId && chef.hatId !== 'none') {
    drawChefHat(ctx, chef.hatId, -chef.r, time);
  }

  // Wobbly 2.5D Food Stack Tower carried above head!
  for (let i = 0; i < chef.stack.length; i++) {
    const stItem = chef.stack[i];
    const def = ITEMS[stItem.itemId];
    const py = -chef.r - 16 - i * 13 + (stItem.swayY || 0) * 0.35;
    const px = stItem.swayX || 0;
    drawFoodPlate(ctx, px, py, def, 0.95);
  }

  // "MAX" badge if carrying full stack capacity
  const cap = getCarryCapacity(save, chef.isHelper);
  if (chef.stack.length >= cap) {
    const topY = -chef.r - 24 - chef.stack.length * 13;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.roundRect(-20, topY - 10, 40, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MAX!', 0, topY - 1);
  }

  ctx.restore(); // end body bob

  // Player / Bot Tag
  if (showTag) {
    ctx.fillStyle = chef.isHelper ? '#475569' : chef.id === 1 ? '#0284c7' : '#be123c';
    ctx.beginPath();
    ctx.roundRect(-18, chef.r + 5, 36, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chef.name, 0, chef.r + 13);
  }

  // Emoji Emote Bubble
  if (chef.emote && chef.emoteTimer > 0) {
    ctx.save();
    ctx.translate(28, -chef.r - 18);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-18, -16, 36, 32, 12);
    ctx.fill();
    ctx.stroke();
    ctx.font = '18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chef.emote, 0, 0);
    ctx.restore();
  }

  ctx.restore();
}

function drawChefHat(ctx, hatId, topY, time) {
  ctx.save();
  ctx.translate(0, topY);
  if (hatId === 'chef') {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-6, -8, 7, 0, Math.PI * 2);
    ctx.arc(6, -8, 7, 0, Math.PI * 2);
    ctx.arc(0, -11, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (hatId === 'visor') {
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-14, -4, 28, 7, 3);
    ctx.fill();
    ctx.stroke();
  } else if (hatId === 'captain') {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-13, -11, 26, 11, 5);
    ctx.fill();
    ctx.stroke();
  } else if (hatId === 'propeller') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, -1, 9, Math.PI, 0);
    ctx.fill();
    const w = Math.abs(Math.cos(time * 16)) * 14 + 3;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-w, -10);
    ctx.lineTo(w, -10);
    ctx.stroke();
  } else if (hatId === 'crown') {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-11, 1);
    ctx.lineTo(-13, -11);
    ctx.lineTo(-4, -4);
    ctx.lineTo(0, -14);
    ctx.lineTo(4, -4);
    ctx.lineTo(13, -11);
    ctx.lineTo(11, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFoodPlate(ctx, x, y, item, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Plate rim
  ctx.fillStyle = item.plate;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 3, 19, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Food emoji icon
  ctx.font = '19px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(item.icon, 0, -2);
  ctx.restore();
}

function drawBandit(ctx, b, time) {
  const hop = Math.abs(Math.sin(time * 11)) * 5;
  ctx.save();
  ctx.translate(b.x, b.y - hop);

  // Red pulsing target ring so players spot & bonk it!
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.arc(0, 4, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = '24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🦝', 0, 1);

  ctx.fillStyle = '#ef4444';
  ctx.font = '900 11px system-ui, sans-serif';
  ctx.fillText('DASH BONK!', 0, -30);
  ctx.restore();
}

function drawCoinToken(ctx, x, y, time) {
  const bob = Math.sin(time * 6 + x) * 3;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#78350f';
  ctx.font = '900 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', 0, 1);
  ctx.restore();
}

function drawSmartGuideLine(ctx, state, time) {
  const p1 = state.players[0];
  if (!p1) return;

  // Guide player during early moments of Stage 1 so 100% of players learn in 3 seconds!
  if (state.stageIndex !== 0 || state.unlockedSet.size >= 2) return;

  let target = null;
  const anyCashTable = state.tables.find((t) => t.cashPile > 0);
  const hungryTable = state.tables.find((t) => t.unlocked && t.customer);
  const firstPad = state.pads.find((pd) => !pd.unlocked);

  if (anyCashTable) {
    target = { x: anyCashTable.cashX, y: anyCashTable.cashY };
  } else if (p1.stack.length > 0 && hungryTable) {
    target = { x: hungryTable.x, y: hungryTable.y };
  } else if (p1.stack.length === 0 && state.stations[0]) {
    if (firstPad && state.unlockedSet.size === 0 && p1.x > 600) {
      target = { x: firstPad.x, y: firstPad.y };
    } else {
      target = { x: state.stations[0].x, y: state.stations[0].y };
    }
  }

  if (!target) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(22, 163, 74, 0.65)';
  ctx.lineWidth = 5;
  ctx.setLineDash([12, 10]);
  ctx.lineDashOffset = -time * 55;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.restore();
}

function drawBottomTip(ctx, text) {
  ctx.save();
  ctx.font = '800 15px system-ui, sans-serif';
  const tw = ctx.measureText(text).width + 34;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect((WORLD_W - tw) * 0.5, WORLD_H - 56, tw, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, WORLD_W * 0.5, WORLD_H - 39);
  ctx.restore();
}
