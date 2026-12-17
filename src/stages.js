// 4 Distinct Restaurant Worlds, Food Items, Physical Upgrade Pads & Chef Cosmetics
// Coordinate Space: 1280 x 720

export const CHEF_SKINS = [
  { id: 'panda', name: 'Mochi Panda', body: '#f8fafc', accent: '#334155', apron: '#ef4444', cost: 0 },
  { id: 'fox', name: 'Ginger Fox', body: '#fb923c', accent: '#9a3412', apron: '#38bdf8', cost: 0 },
  { id: 'otter', name: 'Sea Otter', body: '#2dd4bf', accent: '#115e59', apron: '#facc15', cost: 80 },
  { id: 'shiba', name: 'Sunny Shiba', body: '#facc15', accent: '#a16207', apron: '#f43f5e', cost: 120 },
  { id: 'bunny', name: 'Sakura Bunny', body: '#f472b6', accent: '#9d174d', apron: '#ffffff', cost: 180 },
  { id: 'penguin', name: 'Chilly Pengu', body: '#38bdf8', accent: '#0369a1', apron: '#fde047', cost: 240 },
  { id: 'goldchef', name: 'Golden Master', body: '#fbbf24', accent: '#92400e', apron: '#7c3aed', adUnlock: true },
  { id: 'cybercat', name: 'Neon Neko', body: '#c084fc', accent: '#581c87', apron: '#22d3ee', adUnlock: true }
];

export const CHEF_HATS = [
  { id: 'chef', name: 'Chef Toque', cost: 0 },
  { id: 'none', name: 'No Hat', cost: 0 },
  { id: 'visor', name: 'Boba Visor', cost: 90 },
  { id: 'captain', name: 'Harbor Cap', cost: 140 },
  { id: 'propeller', name: 'Turbo Prop', adUnlock: true },
  { id: 'crown', name: 'Royal Crown', adUnlock: true }
];

export const ITEMS = {
  burger: { id: 'burger', name: 'Burger', icon: '🍔', color: '#f59e0b', plate: '#fef3c7', price: 8 },
  fries:  { id: 'fries',  name: 'Fries',  icon: '🍟', color: '#ef4444', plate: '#fee2e2', price: 11 },
  soda:   { id: 'soda',   name: 'Cola',   icon: '🥤', color: '#38bdf8', plate: '#e0f2fe', price: 15 },

  sushi:  { id: 'sushi',  name: 'Sushi',  icon: '🍣', color: '#fb7185', plate: '#ffe4e6', price: 14 },
  boba:   { id: 'boba',   name: 'Boba',   icon: '🧋', color: '#a855f7', plate: '#f3e8ff', price: 18 },
  ramen:  { id: 'ramen',  name: 'Ramen',  icon: '🍜', color: '#f97316', plate: '#ffedd5', price: 24 },

  pizza:  { id: 'pizza',  name: 'Pizza',  icon: '🍕', color: '#eab308', plate: '#fef9c3', price: 20 },
  gelato: { id: 'gelato', name: 'Gelato', icon: '🍦', color: '#ec4899', plate: '#fce7f3', price: 26 },
  cocoa:  { id: 'cocoa',  name: 'Cocoa',  icon: '☕', color: '#84cc16', plate: '#ecfccb', price: 32 },

  cake:   { id: 'cake',   name: 'Cake',   icon: '🍰', color: '#f43f5e', plate: '#ffe4e6', price: 28 },
  donut:  { id: 'donut',  name: 'Donut',  icon: '🍩', color: '#c084fc', plate: '#f3e8ff', price: 36 },
  feast:  { id: 'feast',  name: 'Royal Feast', icon: '👑', color: '#fbbf24', plate: '#fef3c7', price: 50 }
};

export const STAGES = [
  // ==================== STAGE 1: SUNNY BURGER PLAZA ====================
  {
    id: 0,
    name: 'Sunny Burger Plaza',
    subtitle: 'PICK UP 🍔 • SERVE TABLES • STEP ON GREEN PADS TO EXPAND!',
    bgOuter: '#4ade80',
    bgInner: '#fef9c3',
    floorTileA: '#fffbeb',
    floorTileB: '#fef3c7',
    borderStroke: '#15803d',
    spawn: { x: 420, y: 360 },
    trash: { x: 130, y: 635 },
    zones: [
      { kind: 'boost', x: 520, y: 315, w: 220, h: 90, label: '⚡ TURBO MAT' }
    ],
    stations: [
      { id: 'st_burger', itemId: 'burger', label: 'Burger Grill', x: 230, y: 210, cookTime: 1.05, maxReady: 5, defaultUnlocked: true },
      { id: 'st_fries',  itemId: 'fries',  label: 'Crispy Fryer', x: 230, y: 390, cookTime: 1.2,  maxReady: 5, padId: 'pad_fries' },
      { id: 'st_soda',   itemId: 'soda',   label: 'Cola Fountain', x: 230, y: 560, cookTime: 1.35, maxReady: 5, padId: 'pad_soda' }
    ],
    tables: [
      { id: 'tb_1', label: 'Table 1', x: 900, y: 215, cashX: 815, cashY: 215, defaultUnlocked: true },
      { id: 'tb_2', label: 'Table 2', x: 900, y: 400, cashX: 815, cashY: 400, padId: 'pad_tb2' },
      { id: 'tb_vip', label: 'VIP Limo', x: 1030, y: 580, cashX: 930, cashY: 580, isVip: true, padId: 'pad_vip' }
    ],
    pads: [
      { id: 'pad_fries',   label: '🍟 Fry Station',   cost: 25,  x: 370, y: 390, targetType: 'station' },
      { id: 'pad_tb2',     label: '🪑 Table #2',      cost: 35,  x: 740, y: 400, requires: 'pad_fries', targetType: 'table' },
      { id: 'pad_bot1',    label: '🤖 Helper Chef',   cost: 60,  x: 560, y: 200, requires: 'pad_tb2',   targetType: 'helper', skinId: 'otter' },
      { id: 'pad_soda',    label: '🥤 Cola Bar',      cost: 90,  x: 370, y: 560, requires: 'pad_tb2',   targetType: 'station' },
      { id: 'pad_vip',     label: '👑 VIP Drive-Thru', cost: 135, x: 850, y: 580, requires: 'pad_soda',  targetType: 'table' },
      { id: 'pad_bot2',    label: '🤖 Helper #2',     cost: 185, x: 560, y: 560, requires: 'pad_vip',   targetType: 'helper', skinId: 'shiba' },
      { id: 'pad_next',    label: '⛵ Open Sushi Pier!', cost: 260, x: 640, y: 145, requires: 'pad_vip', targetType: 'nextStage' }
    ]
  },

  // ==================== STAGE 2: HARBOR SUSHI & BOBA PIER ====================
  {
    id: 1,
    name: 'Harbor Sushi & Boba Pier',
    subtitle: 'DASH-BONK SNEAKY RACCOONS 🦝 FOR JACKPOT TIPS!',
    bgOuter: '#0284c7',
    bgInner: '#fed7aa',
    floorTileA: '#ffedd5',
    floorTileB: '#fed7aa',
    borderStroke: '#0369a1',
    spawn: { x: 430, y: 360 },
    trash: { x: 130, y: 635 },
    zones: [
      { kind: 'boost', x: 490, y: 260, w: 280, h: 75, label: '⚡ PIER EXPRESS' },
      { kind: 'boost', x: 490, y: 440, w: 280, h: 75, label: '⚡ PIER EXPRESS' }
    ],
    stations: [
      { id: 'st_sushi', itemId: 'sushi', label: 'Sushi Boat',  x: 225, y: 205, cookTime: 1.05, maxReady: 5, defaultUnlocked: true },
      { id: 'st_boba',  itemId: 'boba',  label: 'Boba Shaker', x: 225, y: 390, cookTime: 1.2,  maxReady: 5, padId: 'pad_boba' },
      { id: 'st_ramen', itemId: 'ramen', label: 'Ramen Pot',   x: 225, y: 565, cookTime: 1.35, maxReady: 5, padId: 'pad_ramen' }
    ],
    tables: [
      { id: 'tb_1', label: 'Deck 1', x: 920, y: 205, cashX: 830, cashY: 205, defaultUnlocked: true },
      { id: 'tb_2', label: 'Deck 2', x: 920, y: 395, cashX: 830, cashY: 395, padId: 'pad_tb2' },
      { id: 'tb_vip', label: 'VIP Yacht', x: 1040, y: 580, cashX: 940, cashY: 580, isVip: true, padId: 'pad_vip' }
    ],
    pads: [
      { id: 'pad_boba',  label: '🧋 Boba Bar',      cost: 45,  x: 370, y: 390, targetType: 'station' },
      { id: 'pad_tb2',   label: '🪑 Harbor Table',  cost: 65,  x: 750, y: 395, requires: 'pad_boba',  targetType: 'table' },
      { id: 'pad_bot1',  label: '🤖 Otter Chef',    cost: 100, x: 580, y: 185, requires: 'pad_tb2',   targetType: 'helper', skinId: 'otter' },
      { id: 'pad_ramen', label: '🍜 Ramen Kitchen', cost: 145, x: 370, y: 565, requires: 'pad_tb2',   targetType: 'station' },
      { id: 'pad_vip',   label: '👑 VIP Yacht Dock', cost: 200, x: 850, y: 580, requires: 'pad_ramen', targetType: 'table' },
      { id: 'pad_bot2',  label: '🤖 Otter #2',      cost: 260, x: 580, y: 580, requires: 'pad_vip',   targetType: 'helper', skinId: 'bunny' },
      { id: 'pad_next',  label: '⛷️ Open Ski Lodge!', cost: 360, x: 640, y: 355, requires: 'pad_vip', targetType: 'nextStage' }
    ]
  },

  // ==================== STAGE 3: FROSTY PIZZA & GELATO LODGE ====================
  {
    id: 2,
    name: 'Frosty Pizza & Gelato Lodge',
    subtitle: 'GLIDE ACROSS THE CENTER ICE RINK AT 1.4x SPEED!',
    bgOuter: '#bae6fd',
    bgInner: '#f0f9ff',
    floorTileA: '#f8fafc',
    floorTileB: '#e0f2fe',
    borderStroke: '#0284c7',
    spawn: { x: 410, y: 360 },
    trash: { x: 130, y: 635 },
    zones: [
      { kind: 'ice', x: 445, y: 195, w: 360, h: 355, label: '❄️ SLICK ICE RINK' }
    ],
    stations: [
      { id: 'st_pizza',  itemId: 'pizza',  label: 'Brick Oven',   x: 225, y: 205, cookTime: 1.05, maxReady: 5, defaultUnlocked: true },
      { id: 'st_gelato', itemId: 'gelato', label: 'Gelato Swirl', x: 225, y: 390, cookTime: 1.2,  maxReady: 5, padId: 'pad_gelato' },
      { id: 'st_cocoa',  itemId: 'cocoa',  label: 'Hot Cocoa',    x: 225, y: 565, cookTime: 1.35, maxReady: 5, padId: 'pad_cocoa' }
    ],
    tables: [
      { id: 'tb_1', label: 'Chalet 1', x: 930, y: 205, cashX: 840, cashY: 205, defaultUnlocked: true },
      { id: 'tb_2', label: 'Chalet 2', x: 930, y: 395, cashX: 840, cashY: 395, padId: 'pad_tb2' },
      { id: 'tb_vip', label: 'Royal Sleigh', x: 1040, y: 580, cashX: 940, cashY: 580, isVip: true, padId: 'pad_vip' }
    ],
    pads: [
      { id: 'pad_gelato', label: '🍦 Gelato Swirl', cost: 65,  x: 365, y: 390, targetType: 'station' },
      { id: 'pad_tb2',    label: '🪑 Chalet Table', cost: 95,  x: 845, y: 305, requires: 'pad_gelato', targetType: 'table' },
      { id: 'pad_bot1',   label: '🤖 Pengu Bot',    cost: 140, x: 620, y: 145, requires: 'pad_tb2',    targetType: 'helper', skinId: 'penguin' },
      { id: 'pad_cocoa',  label: '☕ Cocoa Bar',    cost: 190, x: 365, y: 565, requires: 'pad_tb2',    targetType: 'station' },
      { id: 'pad_vip',    label: '👑 Royal Sleigh', cost: 260, x: 850, y: 580, requires: 'pad_cocoa',  targetType: 'table' },
      { id: 'pad_bot2',   label: '🤖 Pengu #2',     cost: 330, x: 620, y: 605, requires: 'pad_vip',    targetType: 'helper', skinId: 'penguin' },
      { id: 'pad_next',   label: '🏰 Open Sky Castle!', cost: 460, x: 625, y: 370, requires: 'pad_vip', targetType: 'nextStage' }
    ]
  },

  // ==================== STAGE 4: SKY CASTLE ROYAL BANQUET ====================
  {
    id: 3,
    name: 'Sky Castle Royal Banquet',
    subtitle: 'HOP THROUGH WARP PORTALS TO SERVE THE KING!',
    bgOuter: '#4c1d95',
    bgInner: '#faf5ff',
    floorTileA: '#faf5ff',
    floorTileB: '#f3e8ff',
    borderStroke: '#7e22ce',
    spawn: { x: 410, y: 360 },
    trash: { x: 130, y: 635 },
    portals: [
      { x1: 420, y1: 215, x2: 790, y2: 535 }
    ],
    zones: [
      { kind: 'boost', x: 500, y: 325, w: 260, h: 85, label: '⚡ ROYAL CARPET' }
    ],
    stations: [
      { id: 'st_cake',  itemId: 'cake',  label: 'Crown Bakery', x: 225, y: 205, cookTime: 1.05, maxReady: 5, defaultUnlocked: true },
      { id: 'st_donut', itemId: 'donut', label: 'Galaxy Donut', x: 225, y: 390, cookTime: 1.2,  maxReady: 5, padId: 'pad_donut' },
      { id: 'st_feast', itemId: 'feast', label: 'Royal Roast',  x: 225, y: 565, cookTime: 1.35, maxReady: 5, padId: 'pad_feast' }
    ],
    tables: [
      { id: 'tb_1', label: 'Banquet 1', x: 930, y: 205, cashX: 840, cashY: 205, defaultUnlocked: true },
      { id: 'tb_2', label: 'Banquet 2', x: 930, y: 395, cashX: 840, cashY: 395, padId: 'pad_tb2' },
      { id: 'tb_vip', label: 'King Throne', x: 1040, y: 580, cashX: 940, cashY: 580, isVip: true, padId: 'pad_vip' }
    ],
    pads: [
      { id: 'pad_donut', label: '🍩 Donut Bar',     cost: 90,  x: 365, y: 390, targetType: 'station' },
      { id: 'pad_tb2',   label: '🪑 Royal Table',   cost: 130, x: 750, y: 395, requires: 'pad_donut', targetType: 'table' },
      { id: 'pad_bot1',  label: '🤖 Butler Bot',    cost: 180, x: 590, y: 185, requires: 'pad_tb2',   targetType: 'helper', skinId: 'goldchef' },
      { id: 'pad_feast', label: '👑 Royal Feast',   cost: 250, x: 365, y: 565, requires: 'pad_tb2',   targetType: 'station' },
      { id: 'pad_vip',   label: '👑 King Throne',   cost: 340, x: 850, y: 580, requires: 'pad_feast', targetType: 'table' },
      { id: 'pad_bot2',  label: '🤖 Butler #2',     cost: 430, x: 590, y: 580, requires: 'pad_vip',   targetType: 'helper', skinId: 'cybercat' },
      { id: 'pad_next',  label: '🏆 Grand Crown Trophy!', cost: 600, x: 630, y: 245, requires: 'pad_vip', targetType: 'nextStage' }
    ]
  }
];

export function getChefSkin(id) {
  return CHEF_SKINS.find((s) => s.id === id) || CHEF_SKINS[0];
}
