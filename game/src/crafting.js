// Crafting upgrades: spend gathered wood, stone and hide on tools
// that make the rest of the run easier.
//
// Four upgrades, bought with number keys 4-7 (the 1/2/3 craft keys
// already build campfire, shelter and torch). Each one is a real,
// lasting effect — not a cosmetic badge:
//
//   4 Reinforced Axe — every chop yields +1 wood.
//   5 Stone Knife   — every kill yields +1 meat.
//   6 Lantern       — a wider pool of light around the survivor
//                     at night, so the dark closes in less.
//   7 Snare         — a trap set near the north treeline. At each
//                     dawn it has a seeded chance to have caught
//                     a deer overnight (+2 meat, +1 hide, +50).
//                     A sprung snare is used up; buy another.
//
// Costs are paid from the same inventory the campfire and shelter
// draw on, so every purchase is a real choice against building.
// Buying is refused (a 'denied' event, no charge) when the survivor
// cannot afford it or already owns it. The axe and knife bonuses
// are applied here, in this step, by watching the frame's own
// events: 'chop' fires when a chop lands, 'wolfDie' / 'deerDie' /
// 'alphaDie' when a kill lands — so the bonus can never drift from
// what actually happened in the game.

import {
  CRAFT_AXE_COST,
  CRAFT_KNIFE_COST,
  CRAFT_LANTERN_COST,
  CRAFT_SNARE_COST,
  SNARE_CATCH_CHANCE,
  WORLD_WIDTH,
} from './settings.js';

const UPGRADES = [
  {
    key: 'axe',
    label: '4',
    name: 'Reinforced Axe',
    cost: CRAFT_AXE_COST,
    blurb: 'chop yields +1 wood',
  },
  {
    key: 'knife',
    label: '5',
    name: 'Stone Knife',
    cost: CRAFT_KNIFE_COST,
    blurb: 'kills yield +1 meat',
  },
  {
    key: 'lantern',
    label: '6',
    name: 'Lantern',
    cost: CRAFT_LANTERN_COST,
    blurb: 'wider light at night',
  },
  {
    key: 'snare',
    label: '7',
    name: 'Snare',
    cost: CRAFT_SNARE_COST,
    blurb: 'catches a deer overnight',
  },
];

function costText(cost) {
  const parts = [];
  if (cost.wood) parts.push(`${cost.wood} wood`);
  if (cost.stone) parts.push(`${cost.stone} stone`);
  if (cost.hide) parts.push(`${cost.hide} hide`);
  return parts.join(' ');
}

function missingText(s, cost) {
  if (s.inv.wood < cost.wood) return `need ${cost.wood - s.inv.wood} wood`;
  if (s.inv.stone < cost.stone) return `need ${cost.stone - s.inv.stone} stone`;
  if (s.inv.hide < cost.hide) return `need ${cost.hide - s.inv.hide} hide`;
  return 'ready';
}

function canAfford(s, cost) {
  return (
    s.inv.wood >= cost.wood && s.inv.stone >= cost.stone && s.inv.hide >= cost.hide
  );
}

function pay(s, cost) {
  s.inv.wood -= cost.wood;
  s.inv.stone -= cost.stone;
  s.inv.hide -= cost.hide;
}

export function createCrafting(world) {
  const rng = world.rng;
  let owned = { axe: false, knife: false, lantern: false, snare: false };
  let snareSpot = null;
  let lastDay = 1;

  function reset() {
    owned = { axe: false, knife: false, lantern: false, snare: false };
    snareSpot = null;
    lastDay = 1;
  }

  function lanternOwned() {
    return owned.lantern;
  }

  function menuLines(s) {
    return UPGRADES.map((u) => {
      if (owned[u.key]) return `${u.label} ${u.name} — OWNED (${u.blurb})`;
      const state = canAfford(s, u.cost) ? 'ready' : missingText(s, u.cost);
      return `${u.label} ${u.name} — ${costText(u.cost)} — ${state}`;
    });
  }

  function tryBuy(s, key, events) {
    const def = UPGRADES.find((u) => u.key === key);
    if (!def) return;
    if (owned[def.key] || !canAfford(s, def.cost)) {
      events.push({ type: 'denied' });
      return;
    }
    pay(s, def.cost);
    owned[def.key] = true;
    if (def.key === 'snare') {
      snareSpot = {
        x: rng.range(80, WORLD_WIDTH - 80),
        y: rng.range(70, 220),
      };
    }
    events.push({ type: 'craft', kind: def.name });
  }

  function applyBonuses(s, events) {
    for (const ev of events) {
      if (ev.type === 'chop' && owned.axe) {
        s.inv.wood += 1;
        s.gathered += 1;
      }
      if ((ev.type === 'wolfDie' || ev.type === 'deerDie' || ev.type === 'alphaDie') && owned.knife) {
        s.inv.meat += 1;
      }
    }
  }

  function checkSnare(s, events) {
    // Dawn is seen here as the day number changing between steps:
    // the world step that rolls the clock runs after this step.
    if (s.day === lastDay) return;
    lastDay = s.day;
    if (!owned.snare || !snareSpot) return;
    if (!rng.chance(SNARE_CATCH_CHANCE)) return;
    s.inv.meat += 2;
    s.inv.hide += 1;
    s.score += 50;
    owned.snare = false;
    snareSpot = null;
    events.push({ type: 'snareCatch' });
  }

  function step(s, input, events, dt) {
    const out = [];
    if (input && input.upgrade) tryBuy(s, input.upgrade, out);
    applyBonuses(s, events);
    checkSnare(s, out);
    return out;
  }

  return { step, reset, lanternOwned, menuLines, snareSpot: () => snareSpot };
}
