// Staging for screenshots: ?shot=day|night|gather|threat (with
// &seed=N) freezes one scene of the game instead of running the
// loop, then paints it twice and sets window.__shotReady. Every
// scene is driven by the same seeded world and the same fixed step
// as live play, steered by an autopilot that gathers, crafts and
// stands its ground — so a shot is what a short game really looks
// like, and the same seed always gives the same frame.

import { PLAYER_REACH, STEP } from './settings.js';
import { SCREEN_PLAY } from './paint.js';

function nearestOf(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    const d = (item.x - x) ** 2 + (item.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

/**
 * The autopilot's one decision per step: craft when affordable,
 * gather the nearest resource, stand by the fire once it is dark.
 * Returns the input the player step consumes.
 */
function autopilot(s, world) {
  const p = s.player;
  const input = {
    moveX: 0, moveY: 0, aimX: p.x, aimY: p.y,
    action: false, eat: false, rest: false, craft: null, feed: false,
  };
  // Eat when hungry and there is food.
  if (p.hunger < 45 && (s.inv.berry > 0 || s.inv.meat > 0 || s.inv.fish > 0)) input.eat = true;
  // Feed a dying fire before anything else: it is the night's wall.
  if (s.fires.length > 0 && s.fires[0].fuel < 45 && s.inv.wood > 0) {
    const fire = s.fires[0];
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (d < 90) {
      input.feed = true;
      return input;
    }
    input.moveX = (fire.x - p.x) / d;
    input.moveY = (fire.y - p.y) / d;
    input.aimX = fire.x;
    input.aimY = fire.y;
    return input;
  }
  // Build in order: campfire first, then a shelter.
  if (s.fires.length === 0 && s.inv.wood >= 5 && s.inv.stone >= 3) {
    input.craft = 'campfire';
    return input;
  }
  if (s.fires.length > 0 && s.shelters.length === 0 && s.inv.wood >= 8) {
    input.craft = 'shelter';
    return input;
  }
  // After dark, stand in the firelight and fight what comes close.
  const night = s.time >= 66;
  if (night && s.fires.length > 0) {
    const fire = s.fires[0];
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    const wolf = nearestOf(s.wolves.filter((w) => w.hp > 0), p.x, p.y);
    if (d > 70) {
      input.moveX = (fire.x - p.x) / d;
      input.moveY = (fire.y - p.y) / d;
      input.aimX = fire.x;
      input.aimY = fire.y;
    } else if (wolf) {
      input.aimX = wolf.x;
      input.aimY = wolf.y;
      input.action = true;
    }
    return input;
  }
  // By day: walk to the nearest thing worth gathering and work it.
  // Once a fire is built, work the ground near it, so home — fire,
  // shelter, survivor — stays in one frame.
  const trees = s.trees;
  const rocks = s.rocks;
  const bushes = s.bushes.filter((b) => b.berries > 0);
  const all = [...trees, ...rocks, ...bushes];
  let target = nearestOf(all, p.x, p.y);
  if (s.fires.length > 0) {
    const fire = s.fires[0];
    const nearHome = all.filter((t) => (t.x - fire.x) ** 2 + (t.y - fire.y) ** 2 < 520 * 520);
    if (nearHome.length > 0) target = nearestOf(nearHome, p.x, p.y);
  }
  if (!target) return input;
  const d = Math.hypot(target.x - p.x, target.y - p.y);
  input.aimX = target.x;
  input.aimY = target.y;
  if (d > PLAYER_REACH * 0.7) {
    input.moveX = (target.x - p.x) / d;
    input.moveY = (target.y - p.y) / d;
  } else {
    input.action = true;
  }
  return input;
}

function simulate(world, player, creatures, seconds, until) {
  const steps = Math.round(seconds / STEP);
  const seen = [];
  for (let i = 0; i < steps; i += 1) {
    const s = world.state;
    const input = autopilot(s, world);
    seen.push(...player.step(s, world, input, STEP));
    seen.push(...creatures.step(s, STEP));
    seen.push(...world.step(STEP));
    if (until && until(seen, s)) return seen;
    if (s.over || s.won) break;
  }
  return seen;
}

export function stageShot(name, world, player, creatures, readBest) {
  const seed = world.seed;
  world.reset(seed);
  player.reset();
  const s = world.state;

  if (name === 'night') {
    // Gather all day, build, then stand in the firelight as the
    // wolves close in — deep night, fire roaring, pack circling.
    simulate(world, player, creatures, 79, (seen, state) => state.time > 76 && state.wolves.some((w) => w.hp > 0));
  } else if (name === 'gather') {
    // Freeze the instant a chop lands, chips flying, "+1 wood" fresh.
    simulate(world, player, creatures, 40, (seen) => seen.some((e) => e.type === 'chop'));
  } else if (name === 'threat') {
    // Night, no fire to hide behind: walk away from the camp and
    // freeze on the bite, the screen flashing red.
    simulate(world, player, creatures, 70);
    // Lure the wolves: step away from the fire into the dark.
    const fire = s.fires[0];
    if (fire) {
      const away = Math.atan2(s.player.y - fire.y, s.player.x - fire.x);
      // Clamp inside the valley: the old fixed 320 px step could land
      // the survivor on the world's edge or outside it entirely.
      s.player.x = Math.min(2520, Math.max(40, fire.x + Math.cos(away) * 320));
      s.player.y = Math.min(1880, Math.max(40, fire.y + Math.sin(away) * 320));
    }
    simulate(world, player, creatures, 60, (seen) => seen.some((e) => e.type === 'bite'));
  } else {
    // 'day': a full morning's work — campfire built, shelter up,
    // wood and berries in the pack, the valley bright. Stop as soon
    // as both are built (at most 45 s), so the shot always shows a
    // finished camp rather than a half-built one.
    simulate(world, player, creatures, 45, (seen, state) => state.fires.length > 0 && state.shelters.length > 0);
  }
  // The HUD's objective line follows the state, as in live play.
  s.objective = world.objectiveFor(s);
  return { screen: SCREEN_PLAY, bestDays: readBest(), stats: null };
}
