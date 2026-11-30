// Fishing at the pond: stand on the shore, cast with G, and strike
// again while the bobber dips. A cast too early scares the fish off;
// a strike too late and it swims away with your patience. A catch
// lands a fish in the pack — food you can eat like any other meal.
// Not every fish is the same: perch are common and forgiving, trout
// are worth two and strike a shorter window, and a rare catfish is
// worth three but gives you barely a blink. Everything runs on the
// world's seeded random, so a staged replay of the same seed fishes
// the same fish.

import {
  FISH_BITE_MAX, FISH_BITE_MIN, FISH_SCARE_COOLDOWN,
} from './settings.js';
import { POND } from './world.js';

/** What swims in the pond: weight, fish landed, score, bite window. */
const KINDS = [
  { name: 'perch', weight: 0.55, fish: 1, score: 15, window: 1.2 },
  { name: 'trout', weight: 0.3, fish: 2, score: 30, window: 0.95 },
  { name: 'catfish', weight: 0.15, fish: 3, score: 50, window: 0.8 },
];

/** Roll one kind off the weights, on the world's seeded random. */
function rollKind(rng) {
  const roll = rng.next();
  let edge = 0;
  for (const kind of KINDS) {
    edge += kind.weight;
    if (roll < edge) return kind;
  }
  return KINDS[0];
}

/** How far inside the pond's ellipse a point sits: under 1 is water. */
function pondDepth(x, y) {
  const dx = (x - POND.x) / POND.rx;
  const dy = (y - POND.y) / POND.ry;
  return dx * dx + dy * dy;
}

/** The nearest point on the shore: where a cast from here can land. */
function shorePoint(x, y) {
  const depth = pondDepth(x, y);
  if (depth <= 1) return { x, y, depth };
  const scale = 1 / Math.sqrt(depth);
  return {
    x: POND.x + (x - POND.x) * scale,
    y: POND.y + (y - POND.y) * scale,
    depth,
  };
}

export function createFishing(world) {
  const cast = {
    phase: 'idle',
    x: 0,
    y: 0,
    castAt: 0,
    biteAt: 0,
    biteUntil: 0,
    cooldownUntil: 0,
    kind: KINDS[0],
  };

  function reset() {
    cast.phase = 'idle';
    cast.x = 0;
    cast.y = 0;
    cast.castAt = 0;
    cast.biteAt = 0;
    cast.biteUntil = 0;
    cast.cooldownUntil = 0;
    cast.kind = KINDS[0];
  }

  /** Where the bobber is, for the painter — null when the line is dry. */
  function castInfo() {
    if (cast.phase === 'idle') return null;
    return {
      phase: cast.phase,
      x: cast.x,
      y: cast.y,
      // How far through the bite window we are, 0..1, for the dip.
      biteFrac: cast.phase === 'bite'
        ? Math.min(1, (world.state.elapsed - (cast.biteUntil - cast.kind.window)) / cast.kind.window)
        : 0,
    };
  }

  function tryCast(s) {
    const p = s.player;
    if (s.elapsed < cast.cooldownUntil) {
      const left = Math.ceil(cast.cooldownUntil - s.elapsed);
      world.popup(p.x, p.y - 30, `The fish are wary — wait ${left} s`, '#9fc8e8');
      return { type: 'denied' };
    }
    const shore = shorePoint(p.x, p.y);
    if (shore.depth > 1.9) {
      world.popup(p.x, p.y - 30, 'No water nearby — find the pond', '#9fc8e8');
      return { type: 'denied' };
    }
    // The bobber lands a little past the shore, in the shallows.
    // What is down there is decided now, on the seeded random: a
    // rare fish is worth more but gives a shorter bite window.
    const inX = POND.x + (shore.x - POND.x) * 0.82;
    const inY = POND.y + (shore.y - POND.y) * 0.82;
    cast.phase = 'waiting';
    cast.x = inX;
    cast.y = inY;
    cast.castAt = s.elapsed;
    cast.biteAt = s.elapsed + world.rng.range(FISH_BITE_MIN, FISH_BITE_MAX);
    cast.biteUntil = 0;
    cast.kind = rollKind(world.rng);
    world.popup(inX, inY - 26, 'Line cast — watch the bobber…', '#cfe8ff');
    return { type: 'fishCast', x: inX, y: inY };
  }

  function strike(s) {
    const p = s.player;
    if (cast.phase === 'waiting') {
      // Struck before the bite: the splash warns every fish in earshot.
      cast.phase = 'idle';
      cast.cooldownUntil = s.elapsed + FISH_SCARE_COOLDOWN;
      world.burst(cast.x, cast.y, '#9fc8e8', 12, 120);
      world.popup(cast.x, cast.y - 26, 'Too soon — the fish scattered!', '#9fc8e8');
      return { type: 'fishScared' };
    }
    if (cast.phase === 'bite') {
      const kind = cast.kind;
      cast.phase = 'idle';
      s.inv.fish += kind.fish;
      s.score += kind.score;
      world.burst(cast.x, cast.y, '#7ab8e8', 18, 160);
      world.burst(p.x, p.y - 8, '#ffd27a', 8, 90);
      const plural = kind.fish > 1 ? 's' : '';
      world.popup(cast.x, cast.y - 26, `Caught a ${kind.name}! +${kind.fish} fish${plural}  +${kind.score} score`, '#ffd27a');
      return { type: 'fishCaught', fish: kind.fish, kind: kind.name };
    }
    return { type: 'denied' };
  }

  /** One fixed step of the line. Returns events for the main loop. */
  function step(s, input, dt) {
    const events = [];
    if (cast.phase === 'waiting' && s.elapsed >= cast.biteAt) {
      cast.phase = 'bite';
      // A rarer fish gives a shorter window: the bobber dips faster.
      cast.biteUntil = s.elapsed + cast.kind.window;
      world.popup(cast.x, cast.y - 26, 'BITE! Press G now!', '#ffe9a8');
      events.push({ type: 'fishBite', x: cast.x, y: cast.y });
    } else if (cast.phase === 'bite' && s.elapsed >= cast.biteUntil) {
      // The window closed while the survivor watched: gone.
      cast.phase = 'idle';
      world.popup(cast.x, cast.y - 26, 'The fish got away…', '#9fc8e8');
      events.push({ type: 'fishLost' });
    }
    if (input.fish) {
      if (cast.phase === 'idle') events.push(tryCast(s));
      else events.push(strike(s));
    }
    return events;
  }

  return { step, reset, castInfo };
}
