// Top-Down 2.5D Wobbly Food-Stack, Kitchen Stations, Customers, Helper Bots & Raccoon Bandits

export const WORLD_W = 1280;
export const WORLD_H = 720;

export function createChef({ id, name, x, y, skinId, hatId, isHelper = false }) {
  return {
    id,
    name,
    isHelper,
    x,
    y,
    vx: 0,
    vy: 0,
    r: isHelper ? 21 : 24,
    facingX: 0,
    facingY: 1,
    skinId,
    hatId,
    stack: [],           // [{ itemId, swayX, swayY, velX, velY }]
    pickupCooldown: 0,
    serveCooldown: 0,
    padCooldown: 0,
    dashTimer: 0,
    dashCooldown: 0,
    portalCooldown: 0,
    bobPhase: Math.random() * Math.PI * 2,
    emote: null,
    emoteTimer: 0,
    aiTarget: null,
    aiTimer: 0
  };
}

export function triggerChefEmote(chef, emoji) {
  chef.emote = emoji;
  chef.emoteTimer = 2.0;
}

export function getCarryCapacity(save, isHelper) {
  if (isHelper) return 4;
  return 5 + (save.carryLevel || 0) * 2;
}

export function getMoveSpeed(save, state, isHelper) {
  const rushMult = state.rushTimer > 0 ? 1.28 : 1.0;
  if (isHelper) return 235 * rushMult;
  return (295 + (save.speedLevel || 0) * 26) * rushMult;
}

export function getTipMultiplier(save, state) {
  const upgradeMult = 1 + (save.tipLevel || 0) * 0.2;
  const rushMult = state.rushTimer > 0 ? 2.0 : 1.0;
  return upgradeMult * rushMult;
}

export function stepMartSimulation(state, inputs, save, dt, callbacks) {
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 3.5);
  if (state.rushTimer > 0) state.rushTimer = Math.max(0, state.rushTimer - dt);
  if (state.cashComboTimer > 0) {
    state.cashComboTimer -= dt;
    if (state.cashComboTimer <= 0) state.cashCombo = 0;
  }

  const activeStations = state.stations.filter((st) => st.unlocked);
  const activeTables = state.tables.filter((tb) => tb.unlocked);
  const unlockedItemIds = activeStations.map((s) => s.itemId);

  // 1. Kitchen Stations cook fresh food automatically!
  for (const st of activeStations) {
    if (st.readyCount < st.maxReady) {
      const cookMult = state.rushTimer > 0 ? 1.55 : 1.0;
      st.cookProgress += dt * cookMult;
      if (st.cookProgress >= st.cookTime) {
        st.cookProgress = 0;
        st.readyCount++;
        st.popAnim = 1;
      }
    }
    if (st.popAnim > 0) st.popAnim = Math.max(0, st.popAnim - dt * 4);
  }

  // 2. Spawn & Update Customers at Unlocked Tables / VIP Lanes!
  for (const tb of activeTables) {
    if (!tb.customer) {
      tb.respawnTimer -= dt * (state.rushTimer > 0 ? 1.5 : 1);
      if (tb.respawnTimer <= 0 && unlockedItemIds.length > 0) {
        tb.customer = spawnCustomerForTable(tb, unlockedItemIds, state.stageIndex);
      }
    } else {
      const cust = tb.customer;
      if (cust.enterProgress < 1) {
        cust.enterProgress = Math.min(1, cust.enterProgress + dt * 2.6);
      } else if (cust.isVip) {
        // VIP bonus timer gently ticks down (never punishes, just gives 3x golden bonus while hot!)
        cust.vipBonusTimer = Math.max(0, cust.vipBonusTimer - dt);
      }
      if (cust.happyAnim > 0) cust.happyAnim = Math.max(0, cust.happyAnim - dt * 3.5);
    }
  }

  // 3. Mischievous Raccoon Bandit event (starts once 2+ stations are unlocked!)
  if (activeStations.length >= 2) {
    if (!state.bandit) {
      state.banditCooldown -= dt;
      if (state.banditCooldown <= 0) {
        state.banditCooldown = 23 + Math.random() * 10;
        state.bandit = {
          x: Math.random() < 0.5 ? 70 : WORLD_W - 70,
          y: 130 + Math.random() * (WORLD_H - 240),
          vx: 0,
          vy: 0,
          stolenCash: 0,
          fleeing: false,
          bonked: false,
          timer: 14
        };
        callbacks.onBanditSpawn(state.bandit);
      }
    } else {
      updateBandit(state, dt, callbacks);
    }
  }

  // 4. Update Human Chefs & Helper Bots
  const allChefs = [...state.players, ...state.helpers];
  for (const chef of allChefs) {
    if (chef.emoteTimer > 0) {
      chef.emoteTimer -= dt;
      if (chef.emoteTimer <= 0) chef.emote = null;
    }
    if (chef.pickupCooldown > 0) chef.pickupCooldown -= dt;
    if (chef.serveCooldown > 0) chef.serveCooldown -= dt;
    if (chef.padCooldown > 0) chef.padCooldown -= dt;
    if (chef.dashCooldown > 0) chef.dashCooldown -= dt;
    if (chef.portalCooldown > 0) chef.portalCooldown -= dt;

    const input = chef.isHelper
      ? computeHelperAI(chef, state, save)
      : inputs[chef.id] || { dx: 0, dy: 0, dashPressed: false };

    moveAndWobbleChef(chef, input, state, save, dt, callbacks);
    interactWithWorld(chef, state, save, dt, callbacks);
  }

  // Soft chef-vs-chef bump separation
  for (let i = 0; i < allChefs.length; i++) {
    for (let j = i + 1; j < allChefs.length; j++) {
      const a = allChefs[i];
      const b = allChefs[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = a.r + b.r;
      if (d > 0 && d < minD) {
        const push = (minD - d) * 0.5;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  }

  // 5. Update Floating Text Popups & Particles
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.life -= dt;
    pop.y -= 42 * dt;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.94;
    pt.vy *= 0.94;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
}

function spawnCustomerForTable(tb, unlockedItemIds, stageIndex) {
  const emojis = ['🧑', '👩', '🧔', '👵', '🤠', '🧑‍🎨', '🦊', '🐻'];
  const avatar = tb.isVip ? '👑' : emojis[Math.floor(Math.random() * emojis.length)];
  const itemId = unlockedItemIds[Math.floor(Math.random() * unlockedItemIds.length)];
  const maxQty = tb.isVip ? 3 + Math.min(2, stageIndex) : 1 + Math.floor(Math.random() * (2 + Math.min(2, stageIndex)));

  return {
    avatar,
    itemId,
    needed: maxQty,
    total: maxQty,
    isVip: Boolean(tb.isVip),
    vipBonusTimer: tb.isVip ? 18 : 0,
    enterProgress: 0,
    happyAnim: 0
  };
}

function moveAndWobbleChef(chef, input, state, save, dt, callbacks) {
  let dx = input.dx || 0;
  let dy = input.dy || 0;
  const len = Math.hypot(dx, dy);
  if (len > 1) {
    dx /= len;
    dy /= len;
  }

  if (len > 0.08) {
    chef.facingX = dx;
    chef.facingY = dy;
  }

  // Turbo Dash!
  if (input.dashPressed && chef.dashCooldown <= 0 && !chef.isHelper) {
    chef.dashTimer = 0.22;
    chef.dashCooldown = Math.max(0.55, 0.95 - (save.speedLevel || 0) * 0.08);
    if (len < 0.1) {
      dx = chef.facingX;
      dy = chef.facingY;
    }
    spawnMartBurst(state.particles, chef.x, chef.y, '#fef08a', 10, 220);
    callbacks.onDash(chef);
  }

  // Check special floor zones (Ice Rink / Speed Boost Strip)
  let zoneSpeedMult = 1.0;
  let onIce = false;
  for (const z of state.stage.zones || []) {
    if (chef.x > z.x && chef.x < z.x + z.w && chef.y > z.y && chef.y < z.y + z.h) {
      if (z.kind === 'ice') {
        onIce = true;
        zoneSpeedMult = 1.38;
      } else if (z.kind === 'boost') {
        zoneSpeedMult = 1.48;
      }
    }
  }

  const baseSpeed = getMoveSpeed(save, state, chef.isHelper) * zoneSpeedMult;
  const prevVx = chef.vx;
  const prevVy = chef.vy;

  if (chef.dashTimer > 0) {
    chef.dashTimer -= dt;
    chef.vx = chef.facingX * baseSpeed * 2.15;
    chef.vy = chef.facingY * baseSpeed * 2.15;
    if (Math.random() < 0.7) {
      state.particles.push({
        x: chef.x,
        y: chef.y + 10,
        vx: -chef.vx * 0.15,
        vy: -chef.vy * 0.15,
        r: 5,
        color: '#fde047',
        life: 0.22,
        maxLife: 0.22
      });
    }
  } else if (onIce) {
    chef.vx = lerp(chef.vx, dx * baseSpeed, Math.min(1, dt * 4.2));
    chef.vy = lerp(chef.vy, dy * baseSpeed, Math.min(1, dt * 4.2));
  } else {
    chef.vx = lerp(chef.vx, dx * baseSpeed, Math.min(1, dt * 15));
    chef.vy = lerp(chef.vy, dy * baseSpeed, Math.min(1, dt * 15));
  }

  chef.x = clamp(chef.x + chef.vx * dt, 58, WORLD_W - 58);
  chef.y = clamp(chef.y + chef.vy * dt, 86, WORLD_H - 54);

  const speed = Math.hypot(chef.vx, chef.vy);
  if (speed > 25) {
    chef.bobPhase += dt * (8 + speed * 0.02);
  }

  // Wobbly 2.5D Spring-Physics Stack Inertia!
  const accelX = (chef.vx - prevVx) / Math.max(0.008, dt);
  const accelY = (chef.vy - prevVy) / Math.max(0.008, dt);

  for (let i = 0; i < chef.stack.length; i++) {
    const item = chef.stack[i];
    const heightFactor = (i + 1) * 0.55;
    const targetX = clamp(-accelX * 0.0045 * heightFactor, -18 * heightFactor, 18 * heightFactor);
    const targetY = clamp(-accelY * 0.0035 * heightFactor, -12 * heightFactor, 12 * heightFactor);

    item.velX = (item.velX || 0) + (targetX - item.swayX) * 140 * dt;
    item.velY = (item.velY || 0) + (targetY - item.swayY) * 140 * dt;
    item.velX *= Math.exp(-10 * dt);
    item.velY *= Math.exp(-10 * dt);
    item.swayX += item.velX * dt;
    item.swayY += item.velY * dt;
  }
}

function interactWithWorld(chef, state, save, dt, callbacks) {
  const cap = getCarryCapacity(save, chef.isHelper);

  // 1. Teleport Portals (Sky Castle stage!)
  if (chef.portalCooldown <= 0 && state.stage.portals) {
    for (const pr of state.stage.portals) {
      if (Math.hypot(chef.x - pr.x1, chef.y - pr.y1) < 38) {
        chef.x = pr.x2;
        chef.y = pr.y2;
        chef.portalCooldown = 0.55;
        spawnMartBurst(state.particles, pr.x2, pr.y2, '#38bdf8', 14, 220);
        callbacks.onPortal();
        break;
      } else if (Math.hypot(chef.x - pr.x2, chef.y - pr.y2) < 38) {
        chef.x = pr.x1;
        chef.y = pr.y1;
        chef.portalCooldown = 0.55;
        spawnMartBurst(state.particles, pr.x1, pr.y1, '#c084fc', 14, 220);
        callbacks.onPortal();
        break;
      }
    }
  }

  // 2. Pickup Food from Kitchen Stations
  if (chef.stack.length < cap && chef.pickupCooldown <= 0) {
    for (const st of state.stations) {
      if (!st.unlocked || st.readyCount <= 0) continue;
      if (Math.hypot(chef.x - st.x, chef.y - st.y) < 68) {
        st.readyCount--;
        chef.stack.push({ itemId: st.itemId, swayX: 0, swayY: -8, velX: 0, velY: 0 });
        chef.pickupCooldown = 0.13;
        callbacks.onPickupFood(chef, st.itemId, chef.stack.length);
        break;
      }
    }
  }

  // 3. Deliver Matching Food to Hungry Customers!
  if (chef.stack.length > 0 && chef.serveCooldown <= 0) {
    for (const tb of state.tables) {
      if (!tb.unlocked || !tb.customer || tb.customer.enterProgress < 0.8) continue;
      if (Math.hypot(chef.x - tb.x, chef.y - tb.y) < 76) {
        const cust = tb.customer;
        // Find matching item anywhere in stack (top-down so mixed stacks never jam!)
        let matchIdx = -1;
        for (let i = chef.stack.length - 1; i >= 0; i--) {
          if (chef.stack[i].itemId === cust.itemId) {
            matchIdx = i;
            break;
          }
        }
        if (matchIdx !== -1) {
          chef.stack.splice(matchIdx, 1);
          cust.needed--;
          cust.happyAnim = 1;
          chef.serveCooldown = 0.12;
          callbacks.onServeItem(chef, tb);

          if (cust.needed <= 0) {
            // Order Complete -> Spawn Cash Pile!
            const itemDef = state.itemMap[cust.itemId];
            const basePay = (itemDef ? itemDef.price : 10) * cust.total;
            const vipMult = cust.isVip ? (cust.vipBonusTimer > 0 ? 3.0 : 2.0) : 1.0;
            const totalPay = Math.round(basePay * vipMult * getTipMultiplier(save, state));

            tb.cashPile = (tb.cashPile || 0) + totalPay;
            tb.customer = null;
            tb.respawnTimer = tb.isVip ? 4.5 : 1.8;

            spawnMartBurst(state.particles, tb.x, tb.y, '#fde047', 16, 240);
            callbacks.onOrderComplete(chef, tb, totalPay, cust.isVip);
          }
          break;
        }
      }
    }
  }

  // 4. Recycle / Trash Bin (clear unwanted items if hands full — humans only!)
  if (!chef.isHelper && chef.stack.length > 0 && chef.serveCooldown <= 0 && state.stage.trash) {
    const tr = state.stage.trash;
    if (Math.hypot(chef.x - tr.x, chef.y - tr.y) < 52) {
      chef.stack.pop();
      chef.serveCooldown = 0.16;
      callbacks.onTrash(tr.x, tr.y);
    }
  }

  // 5. Vacuum Cash Piles from Tables & Loose Jackpot Coins (Humans collect cash!)
  if (!chef.isHelper) {
    for (const tb of state.tables) {
      if (tb.cashPile > 0 && Math.hypot(chef.x - tb.cashX, chef.y - tb.cashY) < 68) {
        const amt = tb.cashPile;
        tb.cashPile = 0;
        save.cash += amt;
        state.cashCombo = (state.cashCombo || 0) + 1;
        state.cashComboTimer = 1.5;
        state.popups.push({ x: tb.cashX, y: tb.cashY - 12, text: `+$${amt}`, color: '#fde047', life: 0.9 });
        callbacks.onCashCollect(amt, state.cashCombo);
      }
    }

    for (let i = state.looseCoins.length - 1; i >= 0; i--) {
      const lc = state.looseCoins[i];
      const d = Math.hypot(chef.x - lc.x, chef.y - lc.y);
      if (d < 95) {
        lc.x = lerp(lc.x, chef.x, Math.min(1, dt * 14));
        lc.y = lerp(lc.y, chef.y, Math.min(1, dt * 14));
      }
      if (d < 34) {
        save.cash += lc.amount;
        state.cashCombo = (state.cashCombo || 0) + 1;
        state.cashComboTimer = 1.5;
        state.popups.push({ x: lc.x, y: lc.y - 10, text: `+$${lc.amount}`, color: '#4ade80', life: 0.85 });
        state.looseCoins.splice(i, 1);
        callbacks.onCashCollect(lc.amount, state.cashCombo);
      }
    }
  }

  // 6. Bonk Raccoon Bandit!
  if (!chef.isHelper && state.bandit && !state.bandit.bonked) {
    const b = state.bandit;
    if (Math.hypot(chef.x - b.x, chef.y - b.y) < chef.r + 28) {
      b.bonked = true;
      const jackpot = 25 + state.stageIndex * 12 + b.stolenCash;
      for (let k = 0; k < 5; k++) {
        const ang = (Math.PI * 2 * k) / 5;
        state.looseCoins.push({
          x: b.x + Math.cos(ang) * 34,
          y: b.y + Math.sin(ang) * 34,
          amount: Math.ceil(jackpot / 5)
        });
      }
      state.shake = 0.45;
      spawnMartBurst(state.particles, b.x, b.y, '#fb923c', 22, 300);
      state.popups.push({ x: b.x, y: b.y - 24, text: 'BONK! JACKPOT!', color: '#fb923c', life: 1.1 });
      state.bandit = null;
      callbacks.onBanditBonk();
    }
  }

  // 7. Physical Floor Upgrade Pads (Monkey Mart style tik-tik-tik investment!)
  if (!chef.isHelper && save.cash > 0 && chef.padCooldown <= 0) {
    for (const pad of state.pads) {
      if (pad.unlocked) continue;
      if (pad.requires && !state.unlockedSet.has(pad.requires)) continue;

      if (Math.hypot(chef.x - pad.x, chef.y - pad.y) < 50) {
        const remaining = pad.cost - pad.paid;
        const stepPay = Math.max(1, Math.min(remaining, save.cash, Math.ceil(pad.cost / 16)));
        save.cash -= stepPay;
        pad.paid += stepPay;
        chef.padCooldown = 0.055;
        callbacks.onPadTick(pad.paid / pad.cost);

        if (pad.paid >= pad.cost) {
          pad.unlocked = true;
          state.unlockedSet.add(pad.id);
          spawnMartBurst(state.particles, pad.x, pad.y, '#4ade80', 26, 320);
          callbacks.onPadUnlocked(pad);
        }
        break;
      }
    }
  }
}

function updateBandit(state, dt, callbacks) {
  const b = state.bandit;
  if (!b) return;
  b.timer -= dt;

  // Look for a table with a cashPile to swipe!
  let targetTable = null;
  if (!b.fleeing) {
    for (const tb of state.tables) {
      if (tb.cashPile > 0) {
        targetTable = tb;
        break;
      }
    }
  }

  if (b.timer <= 0) b.fleeing = true;

  let tx = b.x < WORLD_W * 0.5 ? -80 : WORLD_W + 80;
  let ty = b.y;

  if (!b.fleeing) {
    if (targetTable) {
      tx = targetTable.cashX;
      ty = targetTable.cashY;
      if (Math.hypot(b.x - tx, b.y - ty) < 28) {
        const swipe = Math.min(15, targetTable.cashPile);
        targetTable.cashPile -= swipe;
        b.stolenCash += swipe * 2; // Drops double when bonked!
        b.fleeing = true;
        state.popups.push({ x: b.x, y: b.y - 20, text: '🦝 CATCH ME!', color: '#f43f5e', life: 1.0 });
      }
    } else {
      tx = WORLD_W * 0.5 + Math.cos(state.time * 1.4) * 260;
      ty = WORLD_H * 0.5 + Math.sin(state.time * 1.4) * 160;
    }
  }

  const ang = Math.atan2(ty - b.y, tx - b.x);
  const spd = b.fleeing ? 205 : 145;
  b.x += Math.cos(ang) * spd * dt;
  b.y += Math.sin(ang) * spd * dt;

  if (b.fleeing && (b.x < -60 || b.x > WORLD_W + 60)) {
    state.bandit = null;
  }
}

function computeHelperAI(bot, state, save) {
  const cap = getCarryCapacity(save, true);

  // Find active customer demand
  const hungryTables = state.tables.filter((t) => t.unlocked && t.customer && t.customer.needed > 0);

  // Does bot already hold an item a hungry customer wants?
  for (const tb of hungryTables) {
    if (bot.stack.some((it) => it.itemId === tb.customer.itemId)) {
      return steerToward(bot, tb.x, tb.y);
    }
  }

  // Otherwise, if bot has space, pick up an item a customer currently wants!
  if (bot.stack.length < cap) {
    for (const tb of hungryTables) {
      const st = state.stations.find(
        (s) => s.unlocked && s.itemId === tb.customer.itemId && s.readyCount > 0
      );
      if (st) {
        return steerToward(bot, st.x, st.y);
      }
    }
    // Or preload any ready station if stack empty
    if (bot.stack.length === 0) {
      const anySt = state.stations.find((s) => s.unlocked && s.readyCount > 0);
      if (anySt) return steerToward(bot, anySt.x, anySt.y);
    }
  }

  // Idle patrol gently near center counter
  const homeX = WORLD_W * 0.5 + (bot.id % 2 === 0 ? -70 : 70);
  const homeY = WORLD_H * 0.52;
  if (Math.hypot(bot.x - homeX, bot.y - homeY) > 24) {
    return steerToward(bot, homeX, homeY);
  }
  return { dx: 0, dy: 0, dashPressed: false };
}

function steerToward(entity, tx, ty) {
  const dx = tx - entity.x;
  const dy = ty - entity.y;
  const d = Math.hypot(dx, dy);
  if (d < 8) return { dx: 0, dy: 0, dashPressed: false };
  return { dx: dx / d, dy: dy / d, dashPressed: false };
}

export function spawnMartBurst(particles, x, y, color, count = 12, maxSpeed = 220) {
  if (particles.length > 240) particles.splice(0, count);
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const spd = (0.35 + Math.random() * 0.65) * maxSpeed;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      r: 3.5 + Math.random() * 4.5,
      color,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6
    });
  }
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}
