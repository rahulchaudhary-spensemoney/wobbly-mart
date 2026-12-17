// Wobbly Mart — Main Controller, Multi-Device Controls & Poki-Compliant UI
// Learned from Game #1:
// - Zero TDZ: All state constants initialized at top BEFORE buildDOM() or boot()
// - 0ms non-blocking boot() while Poki SDK initializes asynchronously
// - Mouse-follow + WASD/Arrows + Split Touch Virtual Joysticks

import { loadSave, writeSave } from './storage.js';
import { poki } from './poki.js';
import { sound } from './audio.js';
import { STAGES, ITEMS, CHEF_SKINS, CHEF_HATS } from './stages.js';
import {
  WORLD_W,
  WORLD_H,
  createChef,
  stepMartSimulation,
  triggerChefEmote
} from './simulation.js';
import { renderMart, computeViewport } from './renderer.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const save = loadSave();
sound.setUserMuted(save.muted);

let isTouchDevice =
  'ontouchstart' in window ||
  (navigator.maxTouchPoints && navigator.maxTouchPoints > 0);

// Top-level input & loop variables (declared first so zero TDZ errors can ever occur!)
const keysDown = new Set();
const justPressed = new Set();

const touchInput = {
  1: { dx: 0, dy: 0, dashPressed: false },
  2: { dx: 0, dy: 0, dashPressed: false }
};

const mousePointer = {
  active: false,
  worldX: WORLD_W * 0.5,
  worldY: WORLD_H * 0.5,
  dashQueued: false
};

let lastFrame = performance.now();
let accumulator = 0;
const FIXED_DT = 1 / 60;
let saveDirtyTimer = 0;

const app = {
  twoPlayer: false,
  stageIndex: save.currentStage || 0,
  modal: null,               // null | 'stageComplete' | 'shop' | 'restaurants'
  shopTab: 'upgrades',       // 'upgrades' | 'skins' | 'hats'
  shopTargetPlayer: 1,
  stageBonusAmount: 150,
  bonusDoubled: false,
  toastTimer: 0,
  state: null
};

const simCallbacks = {
  onPickupFood: (_chef, _itemId, stackCount) => sound.pickupFood(stackCount),
  onServeItem: (_chef, _tb) => sound.serveFood(1),
  onOrderComplete: (chef, _tb, _pay, isVip) => {
    sound.orderDone(isVip);
    save.totalServed = (save.totalServed || 0) + 1;
    if (!chef.isHelper) {
      if (chef.id === 1) save.p1Served = (save.p1Served || 0) + 1;
      else if (chef.id === 2) save.p2Served = (save.p2Served || 0) + 1;
    }
    const sp = save.stageProgress[app.stageIndex];
    if (sp) sp.ordersServed = (sp.ordersServed || 0) + 1;
    saveDirtyTimer = 0.5;
    syncHUD();
  },
  onCashCollect: (_amt, combo) => {
    sound.cashVacuum(combo);
    saveDirtyTimer = 0.3;
    syncHUD();
  },
  onPadTick: (ratio) => {
    sound.padTick(ratio);
    persistStagePads();
    syncHUD();
  },
  onPadUnlocked: (pad) => {
    sound.padUnlock();
    applyPadEffect(pad);
    persistStagePads();
    writeSave(save);
    syncHUD();
  },
  onDash: () => sound.dash(),
  onBanditSpawn: () => {
    sound.banditAlert();
    showToast('🦝 SNEAKY RACCOON! DASH-BONK IT FOR JACKPOT!');
  },
  onBanditBonk: () => {
    sound.banditBonk();
    showToast('💥 BONK! JACKPOT COINS DROPPED!');
  },
  onTrash: () => sound.trash(),
  onPortal: () => sound.portal()
};

injectStyles();
const ui = buildOverlayDOM();
setupInputListeners();
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// Boot immediately on Frame 1!
(function boot() {
  const paramStage = Number(poki.getURLParam('stage'));
  if (!Number.isNaN(paramStage) && paramStage >= 0 && paramStage < STAGES.length) {
    app.stageIndex = paramStage;
  }
  loadRestaurantStage(app.stageIndex, false);
  requestAnimationFrame(loop);

  poki.init().then(() => {
    poki.gameLoadingFinished();
    if (!app.modal) poki.gameplayStart();
  });
})();

// ============================================================================
// STAGE BUILDER & PAD UNLOCK LOGIC
// ============================================================================

function loadRestaurantStage(index, fireStart = true) {
  const idx = Math.max(0, Math.min(STAGES.length - 1, index));
  app.stageIndex = idx;
  save.currentStage = idx;
  if (idx > (save.unlockedStage || 0)) save.unlockedStage = idx;
  writeSave(save);

  const stageDef = JSON.parse(JSON.stringify(STAGES[idx]));
  const sp = save.stageProgress[idx] || { unlockedPads: [], padPaid: {}, ordersServed: 0 };
  const unlockedSet = new Set(sp.unlockedPads || []);

  const stations = stageDef.stations.map((s) => ({
    ...s,
    unlocked: Boolean(s.defaultUnlocked || (s.padId && unlockedSet.has(s.padId))),
    readyCount: s.defaultUnlocked ? 2 : 1,
    cookProgress: 0,
    popAnim: 0
  }));

  const tables = stageDef.tables.map((t) => ({
    ...t,
    unlocked: Boolean(t.defaultUnlocked || (t.padId && unlockedSet.has(t.padId))),
    customer: null,
    respawnTimer: 0.3,
    cashPile: 0
  }));

  const pads = stageDef.pads.map((pd) => ({
    ...pd,
    unlocked: unlockedSet.has(pd.id),
    paid: unlockedSet.has(pd.id) ? pd.cost : Number((sp.padPaid && sp.padPaid[pd.id]) || 0)
  }));

  const players = [
    createChef({
      id: 1,
      name: 'P1',
      x: stageDef.spawn.x,
      y: stageDef.spawn.y,
      skinId: save.p1Skin,
      hatId: save.p1Hat
    })
  ];

  if (app.twoPlayer) {
    players.push(
      createChef({
        id: 2,
        name: 'P2',
        x: stageDef.spawn.x + 54,
        y: stageDef.spawn.y + 18,
        skinId: save.p2Skin,
        hatId: save.p2Hat
      })
    );
  }

  // Spawn any already-unlocked Helper Bots!
  const helpers = [];
  let botCounter = 10;
  for (const pd of pads) {
    if (pd.unlocked && pd.targetType === 'helper') {
      helpers.push(
        createChef({
          id: botCounter++,
          name: 'BOT',
          isHelper: true,
          x: stageDef.spawn.x + (botCounter % 2 === 0 ? -45 : 45),
          y: stageDef.spawn.y - 45,
          skinId: pd.skinId || 'otter',
          hatId: 'chef'
        })
      );
    }
  }

  app.state = {
    stageIndex: idx,
    stage: stageDef,
    itemMap: ITEMS,
    stations,
    tables,
    pads,
    unlockedSet,
    players,
    helpers,
    looseCoins: [],
    particles: [],
    popups: [],
    bandit: null,
    banditCooldown: 18,
    rushTimer: 0,
    cashCombo: 0,
    cashComboTimer: 0,
    shake: 0,
    time: 0
  };

  app.modal = null;
  renderModal();
  syncHUD();
  if (fireStart) poki.gameplayStart();
}

function applyPadEffect(pad) {
  const st = app.state;
  if (!st) return;

  if (pad.targetType === 'station') {
    for (const s of st.stations) {
      if (s.padId === pad.id) {
        s.unlocked = true;
        s.readyCount = 2;
        s.popAnim = 1;
        showToast(`🍳 UNLOCKED ${s.label.toUpperCase()}!`);
      }
    }
  } else if (pad.targetType === 'table') {
    for (const t of st.tables) {
      if (t.padId === pad.id) {
        t.unlocked = true;
        t.respawnTimer = 0.2;
        showToast(`🪑 OPENED ${t.label.toUpperCase()}!`);
      }
    }
  } else if (pad.targetType === 'helper') {
    const botId = 10 + st.helpers.length + 1;
    st.helpers.push(
      createChef({
        id: botId,
        name: 'BOT',
        isHelper: true,
        x: pad.x,
        y: pad.y,
        skinId: pad.skinId || 'otter',
        hatId: 'chef'
      })
    );
    showToast('🤖 HELPER CHEF HIRED!');
  } else if (pad.targetType === 'nextStage') {
    // Stage Complete Celebration!
    poki.gameplayStop();
    sound.stageComplete();
    const bonus = 120 + app.stageIndex * 80;
    app.stageBonusAmount = bonus;
    app.bonusDoubled = false;
    save.cash += bonus;
    if (app.stageIndex + 1 < STAGES.length) {
      save.unlockedStage = Math.max(save.unlockedStage || 0, app.stageIndex + 1);
    }
    writeSave(save);
    app.modal = 'stageComplete';
    renderModal();
    syncHUD();
  }
}

function persistStagePads() {
  if (!app.state) return;
  const idx = app.stageIndex;
  const unlockedPads = [];
  const padPaid = {};
  for (const pd of app.state.pads) {
    if (pd.unlocked) unlockedPads.push(pd.id);
    else if (pd.paid > 0) padPaid[pd.id] = pd.paid;
  }
  save.stageProgress[idx] = {
    ...(save.stageProgress[idx] || {}),
    unlockedPads,
    padPaid
  };
  saveDirtyTimer = 0.25;
}

// ============================================================================
// MAIN LOOP
// ============================================================================

function loop(now) {
  const frameDt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (app.toastTimer > 0) {
    app.toastTimer -= frameDt;
    if (app.toastTimer <= 0) ui.toast.classList.remove('visible');
  }

  if (saveDirtyTimer > 0) {
    saveDirtyTimer -= frameDt;
    if (saveDirtyTimer <= 0) writeSave(save);
  }

  const paused = Boolean(app.modal) || poki.isAdPlaying;

  if (!paused && app.state) {
    accumulator += frameDt;
    while (accumulator >= FIXED_DT) {
      const inputs = buildChefInputs();
      stepMartSimulation(app.state, inputs, save, FIXED_DT, simCallbacks);
      clearEdgeInputs();
      accumulator -= FIXED_DT;
    }
    // Update Rush timer label smoothly
    if (app.state.rushTimer > 0) {
      ui.lblRush.textContent = `🔥 2x (${Math.ceil(app.state.rushTimer)}s)`;
    } else if (ui.lblRush.textContent !== '🎬 2x RUSH') {
      ui.lblRush.textContent = '🎬 2x RUSH';
    }
  }

  if (app.state) {
    renderMart(ctx, canvas.width, canvas.height, app.state, save);
  }

  requestAnimationFrame(loop);
}

// ============================================================================
// MULTI-DEVICE INPUTS (KEYBOARD + MOUSE FOLLOW + SPLIT TOUCH JOYSTICKS)
// ============================================================================

function setupInputListeners() {
  const GAME_KEYS = new Set([
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ShiftLeft',
    'ShiftRight',
    'Enter'
  ]);

  window.addEventListener(
    'keydown',
    (e) => {
      if (GAME_KEYS.has(e.code)) e.preventDefault();
      sound.unlock();
      if (!keysDown.has(e.code)) {
        keysDown.add(e.code);
        justPressed.add(e.code);
      }
      mousePointer.active = false;
    },
    { passive: false }
  );

  window.addEventListener('keyup', (e) => {
    keysDown.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keysDown.clear();
    mousePointer.active = false;
  });

  // 1-Player Mouse Hold/Drag Follow on Canvas!
  const updateMouseWorld = (e) => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const vp = computeViewport(canvas.width, canvas.height);
    const cx = e.clientX * dpr;
    const cy = e.clientY * dpr;
    mousePointer.worldX = (cx - vp.offsetX) / vp.scale;
    mousePointer.worldY = (cy - vp.offsetY) / vp.scale;
  };

  canvas.addEventListener('pointerdown', (e) => {
    sound.unlock();
    if (e.pointerType === 'touch') {
      if (!isTouchDevice) {
        isTouchDevice = true;
        syncTouchVisibility();
      }
      return;
    }
    if (app.modal || poki.isAdPlaying || app.twoPlayer) return;
    if (e.button === 2) {
      mousePointer.dashQueued = true;
      return;
    }
    mousePointer.active = true;
    updateMouseWorld(e);
  });

  canvas.addEventListener('dblclick', () => {
    if (!app.twoPlayer && !app.modal) mousePointer.dashQueued = true;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('pointermove', (e) => {
    if (mousePointer.active) updateMouseWorld(e);
  });

  window.addEventListener('pointerup', () => {
    mousePointer.active = false;
  });
}

function buildChefInputs() {
  if (!app.twoPlayer) {
    // 1P Mode: WASD + Arrows + Mouse Hold/Follow + Touch Joystick all work seamlessly!
    let dx =
      (keysDown.has('KeyD') || keysDown.has('ArrowRight') ? 1 : 0) -
      (keysDown.has('KeyA') || keysDown.has('ArrowLeft') ? 1 : 0);
    let dy =
      (keysDown.has('KeyS') || keysDown.has('ArrowDown') ? 1 : 0) -
      (keysDown.has('KeyW') || keysDown.has('ArrowUp') ? 1 : 0);

    if (Math.abs(touchInput[1].dx) > 0.05 || Math.abs(touchInput[1].dy) > 0.05) {
      dx = touchInput[1].dx;
      dy = touchInput[1].dy;
    } else if (dx === 0 && dy === 0 && mousePointer.active && app.state && app.state.players[0]) {
      const p1 = app.state.players[0];
      const mdx = mousePointer.worldX - p1.x;
      const mdy = mousePointer.worldY - p1.y;
      const dist = Math.hypot(mdx, mdy);
      if (dist > 14) {
        dx = mdx / dist;
        dy = mdy / dist;
      }
    }

    const dashPressed =
      justPressed.has('Space') ||
      justPressed.has('ShiftLeft') ||
      justPressed.has('ShiftRight') ||
      mousePointer.dashQueued ||
      touchInput[1].dashPressed;

    return { 1: { dx, dy, dashPressed } };
  }

  // 2P Co-op Mode: P1 = WASD + Space (or Left Touch), P2 = Arrows + Enter/Shift (or Right Touch)
  let dx1 = (keysDown.has('KeyD') ? 1 : 0) - (keysDown.has('KeyA') ? 1 : 0);
  let dy1 = (keysDown.has('KeyS') ? 1 : 0) - (keysDown.has('KeyW') ? 1 : 0);
  if (Math.abs(touchInput[1].dx) > 0.05 || Math.abs(touchInput[1].dy) > 0.05) {
    dx1 = touchInput[1].dx;
    dy1 = touchInput[1].dy;
  }

  let dx2 = (keysDown.has('ArrowRight') ? 1 : 0) - (keysDown.has('ArrowLeft') ? 1 : 0);
  let dy2 = (keysDown.has('ArrowDown') ? 1 : 0) - (keysDown.has('ArrowUp') ? 1 : 0);
  if (Math.abs(touchInput[2].dx) > 0.05 || Math.abs(touchInput[2].dy) > 0.05) {
    dx2 = touchInput[2].dx;
    dy2 = touchInput[2].dy;
  }

  return {
    1: {
      dx: dx1,
      dy: dy1,
      dashPressed: justPressed.has('Space') || justPressed.has('ShiftLeft') || touchInput[1].dashPressed
    },
    2: {
      dx: dx2,
      dy: dy2,
      dashPressed: justPressed.has('Enter') || justPressed.has('ShiftRight') || touchInput[2].dashPressed
    }
  };
}

function clearEdgeInputs() {
  justPressed.clear();
  mousePointer.dashQueued = false;
  touchInput[1].dashPressed = false;
  touchInput[2].dashPressed = false;
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}

// ============================================================================
// POKI AD WRAPPERS
// ============================================================================

async function runCommercialBreak(afterFn) {
  await poki.commercialBreak(
    () => sound.setAdMuted(true),
    () => {
      sound.setAdMuted(false);
      afterFn();
    }
  );
}

async function runRewardedAd(onReward) {
  const granted = await poki.rewardedBreak(
    () => sound.setAdMuted(true),
    () => sound.setAdMuted(false)
  );
  if (granted) {
    sound.stageComplete();
    onReward();
    writeSave(save);
    syncHUD();
    renderModal();
  }
}

// ============================================================================
// HUD, VIRTUAL JOYSTICKS & MODALS
// ============================================================================

function buildOverlayDOM() {
  const root = document.createElement('div');
  root.id = 'wm-ui';
  root.innerHTML = `
    <div class="wm-topbar">
      <div class="wm-group">
        <button class="wm-pill" id="btn-stages">🏪 <span id="lbl-stage">PLAZA</span></button>
        <button class="wm-pill" id="btn-2p">👥 <span id="lbl-2p">1P / 2P</span></button>
        <button class="wm-pill wm-rush-pill" id="btn-rush"><span id="lbl-rush">🎬 2x RUSH</span></button>
      </div>
      <div class="wm-center" id="lbl-tally"></div>
      <div class="wm-group">
        <button class="wm-pill wm-cash-pill" id="btn-shop">💵 $<span id="lbl-cash">0</span> • ⚡ UPGRADES</button>
        <button class="wm-pill wm-icon-pill" id="btn-touch" title="Toggle Touch Joysticks">📱</button>
        <button class="wm-pill wm-icon-pill" id="btn-mute" title="Mute / Unmute">🔊</button>
      </div>
    </div>

    <div class="wm-emote-bar" id="emote-bar">
      <button class="wm-emote" data-e="🍔">🍔</button>
      <button class="wm-emote" data-e="😂">😂</button>
      <button class="wm-emote" data-e="🔥">🔥</button>
      <button class="wm-emote" data-e="👑">👑</button>
    </div>

    <div class="wm-touch-layer hidden" id="touch-layer"></div>
    <div class="wm-modal-bg hidden" id="modal-bg"></div>
    <div class="wm-toast" id="wm-toast"></div>
  `;
  document.body.appendChild(root);

  const refs = {
    btnStages: root.querySelector('#btn-stages'),
    lblStage: root.querySelector('#lbl-stage'),
    btn2P: root.querySelector('#btn-2p'),
    lbl2P: root.querySelector('#lbl-2p'),
    btnRush: root.querySelector('#btn-rush'),
    lblRush: root.querySelector('#lbl-rush'),
    lblTally: root.querySelector('#lbl-tally'),
    btnShop: root.querySelector('#btn-shop'),
    lblCash: root.querySelector('#lbl-cash'),
    btnTouch: root.querySelector('#btn-touch'),
    btnMute: root.querySelector('#btn-mute'),
    touchLayer: root.querySelector('#touch-layer'),
    modalBg: root.querySelector('#modal-bg'),
    toast: root.querySelector('#wm-toast')
  };

  refs.btnStages.addEventListener('click', () => {
    sound.unlock();
    sound.uiClick();
    openModal('restaurants');
  });

  refs.btn2P.addEventListener('click', () => {
    sound.unlock();
    sound.uiClick();
    app.twoPlayer = !app.twoPlayer;
    rebuildTouchJoysticks(refs.touchLayer);
    loadRestaurantStage(app.stageIndex, true);
    showToast(app.twoPlayer ? '👥 2-PLAYER CO-OP: WASD + ARROWS!' : '👤 1-PLAYER MODE');
  });

  refs.btnRush.addEventListener('click', () => {
    sound.unlock();
    sound.uiClick();
    if (app.state && app.state.rushTimer > 5) {
      showToast('🔥 GOLDEN RUSH HOUR ALREADY ACTIVE!');
      return;
    }
    runRewardedAd(() => {
      if (app.state) app.state.rushTimer = 45;
      showToast('🔥 45s GOLDEN RUSH: 2x TIPS + TURBO SPEED!');
      if (!app.modal) poki.gameplayStart();
    });
  });

  refs.btnShop.addEventListener('click', () => {
    sound.unlock();
    sound.uiClick();
    openModal('shop');
  });

  refs.btnTouch.addEventListener('click', () => {
    sound.unlock();
    sound.uiClick();
    isTouchDevice = !isTouchDevice;
    syncTouchVisibility(refs);
  });

  refs.btnMute.addEventListener('click', () => {
    sound.unlock();
    save.muted = !save.muted;
    sound.setUserMuted(save.muted);
    writeSave(save);
    syncHUD(refs);
  });

  root.querySelectorAll('.wm-emote').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      sound.uiClick();
      if (app.state && app.state.players[0]) {
        triggerChefEmote(app.state.players[0], btn.getAttribute('data-e'));
      }
    });
  });

  rebuildTouchJoysticks(refs.touchLayer);
  syncTouchVisibility(refs);
  return refs;
}

function rebuildTouchJoysticks(container) {
  touchInput[1] = { dx: 0, dy: 0, dashPressed: false };
  touchInput[2] = { dx: 0, dy: 0, dashPressed: false };

  if (!app.twoPlayer) {
    container.innerHTML = `
      <div class="wm-joy-wrap wm-joy-left" data-pid="1">
        <div class="wm-joy-base"><div class="wm-joy-knob"></div></div>
      </div>
      <button class="wm-dash-btn wm-dash-right" data-dash="1">⚡ DASH</button>
    `;
  } else {
    container.innerHTML = `
      <div class="wm-joy-wrap wm-joy-left" data-pid="1">
        <div class="wm-joy-tag">P1</div>
        <div class="wm-joy-base"><div class="wm-joy-knob"></div></div>
        <button class="wm-dash-btn wm-dash-mini" data-dash="1">⚡</button>
      </div>
      <div class="wm-joy-wrap wm-joy-right" data-pid="2">
        <div class="wm-joy-tag">P2</div>
        <button class="wm-dash-btn wm-dash-mini" data-dash="2">⚡</button>
        <div class="wm-joy-base"><div class="wm-joy-knob"></div></div>
      </div>
    `;
  }

  container.querySelectorAll('.wm-joy-wrap').forEach((wrap) => {
    const pid = Number(wrap.getAttribute('data-pid'));
    const base = wrap.querySelector('.wm-joy-base');
    const knob = wrap.querySelector('.wm-joy-knob');
    let activePointer = null;

    const updateStick = (e) => {
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const maxR = rect.width * 0.42;
      const d = Math.hypot(dx, dy);
      const clamped = Math.min(maxR, d);
      const nx = d > 0 ? dx / d : 0;
      const ny = d > 0 ? dy / d : 0;
      knob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
      touchInput[pid].dx = (nx * clamped) / maxR;
      touchInput[pid].dy = (ny * clamped) / maxR;
    };

    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sound.unlock();
      activePointer = e.pointerId;
      base.setPointerCapture(e.pointerId);
      updateStick(e);
    });

    base.addEventListener('pointermove', (e) => {
      if (e.pointerId === activePointer) updateStick(e);
    });

    const resetStick = (e) => {
      if (e.pointerId === activePointer) {
        activePointer = null;
        knob.style.transform = 'translate(0px, 0px)';
        touchInput[pid].dx = 0;
        touchInput[pid].dy = 0;
      }
    };
    base.addEventListener('pointerup', resetStick);
    base.addEventListener('pointercancel', resetStick);
  });

  container.querySelectorAll('[data-dash]').forEach((btn) => {
    const pid = Number(btn.getAttribute('data-dash'));
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sound.unlock();
      touchInput[pid].dashPressed = true;
    });
  });
}

function syncTouchVisibility(refs = ui) {
  if (!refs) return;
  refs.touchLayer.classList.toggle('hidden', !isTouchDevice || Boolean(app.modal));
}

function syncHUD(refs = ui) {
  if (!refs) return;
  const st = STAGES[app.stageIndex];
  refs.lblStage.textContent = `${app.stageIndex + 1}/4 ${st.name.split(' ')[0].toUpperCase()}`;
  refs.lbl2P.textContent = app.twoPlayer ? '2P CO-OP' : '1P / 2P';
  refs.btn2P.classList.toggle('active-pill', app.twoPlayer);
  refs.lblCash.textContent = String(save.cash);
  refs.btnMute.textContent = save.muted ? '🔇' : '🔊';

  const unlockedPadsCount = app.state
    ? app.state.pads.filter((p) => p.unlocked).length
    : 0;
  const totalPads = app.state ? app.state.pads.length : 7;

  if (app.twoPlayer) {
    refs.lblTally.innerHTML = `<span class="wm-badge">🍽️ P1: ${save.p1Served || 0} • P2: ${save.p2Served || 0} • ⭐ ${unlockedPadsCount}/${totalPads}</span>`;
  } else {
    refs.lblTally.innerHTML = `<span class="wm-badge">${st.name} • ⭐ ${unlockedPadsCount}/${totalPads} Built</span>`;
  }
}

function openModal(kind) {
  poki.gameplayStop();
  app.modal = kind;
  syncTouchVisibility();
  renderModal();
}

function closeModal() {
  app.modal = null;
  ui.modalBg.classList.add('hidden');
  syncTouchVisibility();
  syncHUD();
  poki.gameplayStart();
}

function renderModal() {
  const bg = ui.modalBg;
  syncTouchVisibility();
  if (!app.modal) {
    bg.classList.add('hidden');
    bg.innerHTML = '';
    return;
  }
  bg.classList.remove('hidden');

  if (app.modal === 'stageComplete') {
    const hasNext = app.stageIndex + 1 < STAGES.length;
    const nextName = hasNext ? STAGES[app.stageIndex + 1].name : 'Grand Master Mode';

    // Poki UI Rule: Standard non-rewarded continue button is equal or larger than 🎬 rewarded button
    bg.innerHTML = `
      <div class="wm-card">
        <div class="wm-big-icon">🏆</div>
        <h2>${STAGES[app.stageIndex].name.toUpperCase()} MASTERED!</h2>
        <p class="wm-sub">Expansion Bonus: <b>+$${app.stageBonusAmount}</b> • Next: <b>${nextName}</b></p>
        <div class="wm-btn-row">
          ${
            !app.bonusDoubled
              ? `<button class="wm-btn wm-btn-ad" id="m-double">🎬 2x BONUS (+$${app.stageBonusAmount})</button>`
              : `<button class="wm-btn wm-btn-off" disabled>✅ 2x CLAIMED</button>`
          }
          <button class="wm-btn wm-btn-go" id="m-next">
            ${hasNext ? 'OPEN NEXT RESTAURANT ▶' : 'KEEP COOKING ▶'}
          </button>
        </div>
        <div class="wm-sub-row">
          <button class="wm-btn wm-btn-ghost" id="m-share">🔗 INVITE FRIEND</button>
        </div>
      </div>
    `;

    const dbl = bg.querySelector('#m-double');
    if (dbl) {
      dbl.addEventListener('click', () => {
        sound.uiClick();
        runRewardedAd(() => {
          app.bonusDoubled = true;
          save.cash += app.stageBonusAmount;
          showToast(`💵 +$${app.stageBonusAmount} BONUS CASH!`);
        });
      });
    }

    bg.querySelector('#m-next').addEventListener('click', () => {
      sound.uiClick();
      runCommercialBreak(() => {
        if (hasNext) loadRestaurantStage(app.stageIndex + 1, true);
        else closeModal();
      });
    });

    bg.querySelector('#m-share').addEventListener('click', async () => {
      sound.uiClick();
      const url = await poki.shareableURL({ stage: app.stageIndex });
      try {
        await navigator.clipboard.writeText(url);
        showToast('🔗 RESTAURANT LINK COPIED!');
      } catch (_e) {
        showToast('🔗 LINK READY!');
      }
    });
    return;
  }

  if (app.modal === 'restaurants') {
    const cards = STAGES.map((st, idx) => {
      const unlocked = idx <= (save.unlockedStage || 0);
      const doneCount = (save.stageProgress[idx]?.unlockedPads || []).length;
      const cur = idx === app.stageIndex;
      return `
        <button class="wm-stage-card ${unlocked ? '' : 'locked'} ${cur ? 'current' : ''}" data-idx="${idx}" ${unlocked ? '' : 'disabled'}>
          <div class="wm-st-title">${unlocked ? `🏪 ${idx + 1}. ${st.name}` : `🔒 ${idx + 1}. ${st.name}`}</div>
          <div class="wm-st-prog">${unlocked ? `⭐ ${doneCount}/${st.pads.length} Upgrades Built` : 'Complete previous restaurant to unlock!'}</div>
        </button>
      `;
    }).join('');

    bg.innerHTML = `
      <div class="wm-card wm-card-wide">
        <div class="wm-hdr">
          <h2>🏪 SELECT RESTAURANT</h2>
          <button class="wm-x" id="m-x">✕</button>
        </div>
        <div class="wm-stage-list">${cards}</div>
      </div>
    `;

    bg.querySelector('#m-x').addEventListener('click', () => {
      sound.uiClick();
      closeModal();
    });

    bg.querySelectorAll('.wm-stage-card:not(.locked)').forEach((b) => {
      b.addEventListener('click', () => {
        sound.uiClick();
        const idx = Number(b.getAttribute('data-idx'));
        runCommercialBreak(() => loadRestaurantStage(idx, true));
      });
    });
    return;
  }

  if (app.modal === 'shop') {
    let bodyHTML = '';

    if (app.shopTab === 'upgrades') {
      const carryCost = 50 + (save.carryLevel || 0) * 65;
      const speedCost = 45 + (save.speedLevel || 0) * 60;
      const tipCost = 60 + (save.tipLevel || 0) * 75;

      bodyHTML = `
        <div class="wm-upg-list">
          <div class="wm-upg-row">
            <div>
              <b>🥞 Tray Stack Capacity (Lv.${(save.carryLevel || 0) + 1})</b>
              <div class="wm-muted">Carry ${5 + (save.carryLevel || 0) * 2} → ${7 + (save.carryLevel || 0) * 2} plates at once</div>
            </div>
            <button class="wm-upg-btn" data-upg="carry" ${save.carryLevel >= 5 ? 'disabled' : ''}>
              ${save.carryLevel >= 5 ? 'MAX' : `💵 $${carryCost}`}
            </button>
          </div>
          <div class="wm-upg-row">
            <div>
              <b>⚡ Turbo Scooter Speed (Lv.${(save.speedLevel || 0) + 1})</b>
              <div class="wm-muted">Faster walking & shorter Dash cooldown</div>
            </div>
            <button class="wm-upg-btn" data-upg="speed" ${save.speedLevel >= 5 ? 'disabled' : ''}>
              ${save.speedLevel >= 5 ? 'MAX' : `💵 $${speedCost}`}
            </button>
          </div>
          <div class="wm-upg-row">
            <div>
              <b>💰 Golden Tip Jar (Lv.${(save.tipLevel || 0) + 1})</b>
              <div class="wm-muted">+${((save.tipLevel || 0) + 1) * 20}% cash earned on every order!</div>
            </div>
            <button class="wm-upg-btn" data-upg="tip" ${save.tipLevel >= 5 ? 'disabled' : ''}>
              ${save.tipLevel >= 5 ? 'MAX' : `💵 $${tipCost}`}
            </button>
          </div>
        </div>
      `;
    } else {
      const list = app.shopTab === 'skins' ? CHEF_SKINS : CHEF_HATS;
      const ownedArr = app.shopTab === 'skins' ? save.unlockedSkins : save.unlockedHats;
      const eqKey =
        app.shopTab === 'skins'
          ? app.shopTargetPlayer === 1 ? 'p1Skin' : 'p2Skin'
          : app.shopTargetPlayer === 1 ? 'p1Hat' : 'p2Hat';

      bodyHTML = `<div class="wm-cos-grid">${list
        .map((it) => {
          const owned = ownedArr.includes(it.id);
          const eq = save[eqKey] === it.id;
          const swatch =
            app.shopTab === 'skins'
              ? `<span class="wm-dot" style="background:${it.body};border-color:${it.apron}"></span>`
              : `<span style="font-size:22px">👨‍🍳</span>`;
          const cta = eq ? '✅ EQUIPPED' : owned ? 'EQUIP' : it.adUnlock ? '🎬 FREE' : `💵 $${it.cost}`;
          return `
            <button class="wm-cos-item ${eq ? 'eq' : ''}" data-cid="${it.id}">
              ${swatch}
              <b>${it.name}</b>
              <span class="wm-cta">${cta}</span>
            </button>
          `;
        })
        .join('')}</div>`;
    }

    bg.innerHTML = `
      <div class="wm-card wm-card-wide">
        <div class="wm-hdr">
          <h2>⚡ CHEF UPGRADES & WARDROBE • 💵 $${save.cash}</h2>
          <button class="wm-x" id="m-x">✕</button>
        </div>

        <div class="wm-tabs-bar">
          <div class="wm-tabs">
            <button class="wm-tab ${app.shopTab === 'upgrades' ? 'active' : ''}" data-t="upgrades">⚡ Stats</button>
            <button class="wm-tab ${app.shopTab === 'skins' ? 'active' : ''}" data-t="skins">🐼 Chefs</button>
            <button class="wm-tab ${app.shopTab === 'hats' ? 'active' : ''}" data-t="hats">🎩 Hats</button>
          </div>
          <div class="wm-tabs">
            <button class="wm-tab ${app.shopTargetPlayer === 1 ? 'active' : ''}" data-p="1">P1</button>
            <button class="wm-tab ${app.shopTargetPlayer === 2 ? 'active' : ''}" data-p="2">P2</button>
            <button class="wm-tab wm-ad-cash" id="m-ad-cash">🎬 +$100</button>
          </div>
        </div>

        ${bodyHTML}

        <div class="wm-sub-row" style="margin-top:14px">
          <button class="wm-btn wm-btn-go" id="m-resume">BACK TO KITCHEN ▶</button>
        </div>
      </div>
    `;

    bg.querySelector('#m-x').addEventListener('click', () => {
      sound.uiClick();
      syncChefCosmetics();
      closeModal();
    });
    bg.querySelector('#m-resume').addEventListener('click', () => {
      sound.uiClick();
      syncChefCosmetics();
      closeModal();
    });

    bg.querySelector('#m-ad-cash').addEventListener('click', () => {
      sound.uiClick();
      runRewardedAd(() => {
        save.cash += 100;
        showToast('💵 +$100 FREE KITCHEN GRANT!');
      });
    });

    bg.querySelectorAll('[data-t]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.uiClick();
        app.shopTab = b.getAttribute('data-t');
        renderModal();
      });
    });

    bg.querySelectorAll('[data-p]').forEach((b) => {
      b.addEventListener('click', () => {
        sound.uiClick();
        app.shopTargetPlayer = Number(b.getAttribute('data-p'));
        renderModal();
      });
    });

    bg.querySelectorAll('[data-upg]').forEach((b) => {
      b.addEventListener('click', () => {
        const kind = b.getAttribute('data-upg');
        const cost =
          kind === 'carry'
            ? 50 + (save.carryLevel || 0) * 65
            : kind === 'speed'
              ? 45 + (save.speedLevel || 0) * 60
              : 60 + (save.tipLevel || 0) * 75;
        if (save.cash >= cost) {
          save.cash -= cost;
          if (kind === 'carry') save.carryLevel = (save.carryLevel || 0) + 1;
          else if (kind === 'speed') save.speedLevel = (save.speedLevel || 0) + 1;
          else save.tipLevel = (save.tipLevel || 0) + 1;
          sound.padUnlock();
          writeSave(save);
          syncHUD();
          renderModal();
        } else {
          sound.trash();
          showToast('💵 NEED MORE CASH — SERVE TABLES OR WATCH 🎬 +$100!');
        }
      });
    });

    bg.querySelectorAll('[data-cid]').forEach((b) => {
      b.addEventListener('click', () => {
        const cid = b.getAttribute('data-cid');
        const list = app.shopTab === 'skins' ? CHEF_SKINS : CHEF_HATS;
        const ownedArr = app.shopTab === 'skins' ? save.unlockedSkins : save.unlockedHats;
        const eqKey =
          app.shopTab === 'skins'
            ? app.shopTargetPlayer === 1 ? 'p1Skin' : 'p2Skin'
            : app.shopTargetPlayer === 1 ? 'p1Hat' : 'p2Hat';
        const item = list.find((x) => x.id === cid);
        if (!item) return;

        if (ownedArr.includes(cid)) {
          sound.uiClick();
          save[eqKey] = cid;
          writeSave(save);
          syncChefCosmetics();
          renderModal();
          return;
        }
        if (item.adUnlock) {
          sound.uiClick();
          runRewardedAd(() => {
            ownedArr.push(cid);
            save[eqKey] = cid;
            syncChefCosmetics();
            showToast(`🎉 UNLOCKED ${item.name.toUpperCase()}!`);
          });
          return;
        }
        if (save.cash >= item.cost) {
          save.cash -= item.cost;
          ownedArr.push(cid);
          save[eqKey] = cid;
          sound.padUnlock();
          writeSave(save);
          syncChefCosmetics();
          syncHUD();
          renderModal();
        } else {
          sound.trash();
          showToast('💵 NEED MORE CASH!');
        }
      });
    });
  }
}

function syncChefCosmetics() {
  if (!app.state) return;
  for (const p of app.state.players) {
    if (p.id === 1) {
      p.skinId = save.p1Skin;
      p.hatId = save.p1Hat;
    } else if (p.id === 2) {
      p.skinId = save.p2Skin;
      p.hatId = save.p2Hat;
    }
  }
}

function showToast(msg) {
  app.toastTimer = 2.3;
  ui.toast.textContent = msg;
  ui.toast.classList.add('visible');
}

function injectStyles() {
  const s = document.createElement('style');
  s.textContent = `
    #wm-ui { position: fixed; inset: 0; pointer-events: none; z-index: 10; }
    .hidden { display: none !important; }
    .wm-topbar {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 14px; gap: 8px; flex-wrap: wrap;
    }
    .wm-group { display: flex; align-items: center; gap: 7px; pointer-events: auto; }
    .wm-badge {
      background: rgba(15,23,42,0.7); color: #ffffff;
      padding: 6px 14px; border-radius: 999px; font-weight: 800; font-size: 13px;
    }
    .wm-pill {
      pointer-events: auto; border: 2.5px solid #0f172a; background: #ffffff;
      color: #0f172a; font-weight: 900; font-size: 13px; padding: 7px 13px;
      border-radius: 999px; cursor: pointer; box-shadow: 0 4px 0 rgba(15,23,42,0.35);
    }
    .wm-pill:active { transform: translateY(2px); }
    .wm-pill.active-pill { background: #fde047; }
    .wm-rush-pill { background: #c084fc; color: #ffffff; }
    .wm-cash-pill { background: #dcfce7; color: #052e16; }
    .wm-icon-pill { padding: 7px 11px; font-size: 15px; }

    .wm-emote-bar {
      position: fixed; left: 14px; bottom: 14px; display: flex; gap: 6px; pointer-events: auto;
    }
    .wm-emote {
      width: 38px; height: 38px; border-radius: 50%; border: 2px solid #0f172a;
      background: rgba(255,255,255,0.9); font-size: 18px; cursor: pointer;
      box-shadow: 0 3px 0 rgba(15,23,42,0.28);
    }

    /* Virtual Touch Joysticks */
    .wm-touch-layer { position: fixed; inset: 0; pointer-events: none; }
    .wm-joy-wrap {
      position: fixed; bottom: 24px; display: flex; align-items: center; gap: 12px; pointer-events: auto;
    }
    .wm-joy-left { left: 22px; bottom: 60px; }
    .wm-joy-right { right: 22px; bottom: 26px; }
    .wm-joy-tag {
      background: #0f172a; color: #fff; font-weight: 900; font-size: 12px;
      padding: 4px 8px; border-radius: 8px;
    }
    .wm-joy-base {
      width: 112px; height: 112px; border-radius: 50%;
      background: rgba(255,255,255,0.42); border: 3px solid rgba(15,23,42,0.6);
      display: flex; align-items: center; justify-content: center; touch-action: none;
    }
    .wm-joy-knob {
      width: 48px; height: 48px; border-radius: 50%;
      background: rgba(250, 204, 21, 0.92); border: 3px solid #0f172a;
      pointer-events: none;
    }
    .wm-dash-btn {
      pointer-events: auto; border: 3px solid #0f172a; border-radius: 50%;
      background: #fb923c; color: #fff; font-weight: 900; cursor: pointer;
      box-shadow: 0 5px 0 rgba(15,23,42,0.35);
    }
    .wm-dash-right { position: fixed; right: 26px; bottom: 38px; width: 88px; height: 88px; font-size: 15px; }
    .wm-dash-mini { width: 58px; height: 58px; font-size: 20px; }

    /* Modals */
    .wm-modal-bg {
      position: fixed; inset: 0; background: rgba(15,23,42,0.68);
      backdrop-filter: blur(5px); display: flex; align-items: center; justify-content: center;
      padding: 16px; pointer-events: auto;
    }
    .wm-card {
      background: #ffffff; border: 4px solid #0f172a; border-radius: 26px;
      padding: 22px; max-width: 480px; width: 100%; text-align: center;
      box-shadow: 0 12px 0 rgba(15,23,42,0.45); max-height: 90vh; overflow-y: auto;
    }
    .wm-card-wide { max-width: 660px; }
    .wm-hdr { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .wm-card h2 { font-size: 20px; font-weight: 900; color: #0f172a; }
    .wm-x {
      width: 36px; height: 36px; border-radius: 50%; border: 2.5px solid #0f172a;
      background: #f1f5f9; font-weight: 900; cursor: pointer;
    }
    .wm-big-icon { font-size: 46px; }
    .wm-sub { color: #334155; margin: 8px 0 16px; font-size: 15px; }
    .wm-btn-row { display: flex; gap: 10px; flex-wrap: wrap; }
    .wm-sub-row { display: flex; gap: 10px; justify-content: center; margin-top: 10px; }
    .wm-btn {
      border: 3px solid #0f172a; border-radius: 16px; padding: 13px 16px;
      font-weight: 900; font-size: 15px; cursor: pointer; box-shadow: 0 4px 0 #0f172a;
      flex: 1; min-width: 155px;
    }
    /* Poki Hierarchy: Standard button larger/equal to 🎬 rewarded button */
    .wm-btn-go { background: #4ade80; color: #052e16; flex: 1.3; font-size: 16px; }
    .wm-btn-ad { background: #c084fc; color: #ffffff; flex: 1; }
    .wm-btn-off { background: #e2e8f0; color: #64748b; box-shadow: none; }
    .wm-btn-ghost { background: #f1f5f9; color: #0f172a; padding: 9px 14px; font-size: 13px; }

    .wm-stage-list, .wm-upg-list { display: flex; flex-direction: column; gap: 9px; text-align: left; }
    .wm-stage-card {
      border: 2.5px solid #0f172a; border-radius: 16px; padding: 12px 14px;
      background: #f8fafc; cursor: pointer; text-align: left; box-shadow: 0 3px 0 #0f172a;
    }
    .wm-stage-card.current { background: #fef9c3; }
    .wm-stage-card.locked { opacity: 0.48; cursor: not-allowed; box-shadow: none; }
    .wm-st-title { font-weight: 900; font-size: 16px; color: #0f172a; }
    .wm-st-prog { font-size: 13px; color: #475569; margin-top: 3px; }

    .wm-upg-row {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      border: 2.5px solid #0f172a; border-radius: 16px; padding: 11px 14px; background: #f8fafc;
    }
    .wm-muted { font-size: 12px; color: #64748b; margin-top: 2px; }
    .wm-upg-btn {
      border: 2.5px solid #0f172a; border-radius: 12px; background: #4ade80;
      padding: 9px 14px; font-weight: 900; cursor: pointer; white-space: nowrap;
      box-shadow: 0 3px 0 #0f172a;
    }
    .wm-tabs-bar { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; }
    .wm-tabs { display: flex; gap: 6px; }
    .wm-tab {
      border: 2px solid #0f172a; border-radius: 999px; background: #f1f5f9;
      padding: 6px 12px; font-weight: 800; font-size: 13px; cursor: pointer;
    }
    .wm-tab.active { background: #fde047; }
    .wm-ad-cash { background: #c084fc; color: #ffffff; }
    .wm-cos-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(135px, 1fr)); gap: 9px; }
    .wm-cos-item {
      border: 2.5px solid #0f172a; border-radius: 16px; padding: 10px 8px;
      background: #f8fafc; display: flex; flex-direction: column; align-items: center; gap: 5px;
      cursor: pointer; box-shadow: 0 3px 0 #0f172a;
    }
    .wm-cos-item.eq { background: #dcfce7; }
    .wm-dot { width: 34px; height: 34px; border-radius: 50%; border: 3px solid #0f172a; display: inline-block; }
    .wm-cta { font-size: 11px; font-weight: 900; background: #e2e8f0; padding: 3px 8px; border-radius: 999px; }

    .wm-toast {
      position: fixed; bottom: 22px; left: 50%; transform: translateX(-50%) translateY(20px);
      background: #0f172a; color: #fef08a; padding: 9px 18px; border-radius: 999px;
      font-weight: 800; font-size: 14px; opacity: 0; transition: all 0.2s ease; pointer-events: none;
    }
    .wm-toast.visible { opacity: 1; transform: translateX(-50%) translateY(0); }

    @media (max-width: 640px) {
      .wm-center { display: none; }
      .wm-pill { padding: 6px 10px; font-size: 12px; }
      .wm-emote-bar { top: 54px; bottom: auto; left: 10px; flex-direction: column; }
    }
  `;
  document.head.appendChild(s);
}
