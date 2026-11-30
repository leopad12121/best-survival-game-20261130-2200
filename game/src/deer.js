// Deer: the valley's shy grazers. By day they drift between the
// meadows, heads down, and bolt the moment a survivor comes close —
// so hunting one means creeping in or cutting it off, not charging
// it. Two axe hits bring one down for meat and hide. At night they
// slip away to the treeline and are gone by dawn's light. All of it
// runs on the world's seeded random.

import {
  DEER_FLEE_RADIUS, DEER_FLEE_SPEED, DEER_GRAZE_SPEED, DEER_HEALTH,
  DEER_MAX, WORLD_HEIGHT, WORLD_WIDTH,
} from './settings.js';
import { isNight } from './world.js';

function gap(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clampEdge(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function createDeer(world) {
  let spawnWait = 0;

  function reset() {
    spawnWait = 2;
  }

  function spawnOne(s) {
    const p = s.player;
    const angle = world.rng.range(0, Math.PI * 2);
    const radius = world.rng.range(320, 620);
    const x = clampEdge(p.x + Math.cos(angle) * radius, 70, WORLD_WIDTH - 70);
    const y = clampEdge(p.y + Math.sin(angle) * radius, 70, WORLD_HEIGHT - 70);
    s.deer.push({
      x, y, hp: DEER_HEALTH, state: 'graze', stateT: 0,
      dirX: world.rng.next() < 0.5 ? -1 : 1, dirY: 0,
      headDown: world.rng.range(0, Math.PI * 2),
      wanderX: x, wanderY: y, flash: 0, knockX: 0, knockY: 0,
      size: world.rng.range(0.9, 1.15),
    });
  }

  function pickWander(deer) {
    const a = world.rng.range(0, Math.PI * 2);
    const r = world.rng.range(60, 170);
    deer.wanderX = clampEdge(deer.x + Math.cos(a) * r, 70, WORLD_WIDTH - 70);
    deer.wanderY = clampEdge(deer.y + Math.sin(a) * r, 70, WORLD_HEIGHT - 70);
  }

  /** One fixed step for every deer. Returns no events; kills are reported by the axe. */
  function step(s, dt) {
    const p = s.player;
    const night = isNight(s.time);

    if (spawnWait > 0) spawnWait -= dt;
    // New deer wander in by day, a few at a time, never at night.
    if (!night && spawnWait <= 0) {
      const alive = s.deer.filter((d) => d.hp > 0).length;
      if (alive < DEER_MAX && world.rng.chance(dt * 0.12)) {
        spawnOne(s);
        spawnWait = world.rng.range(6, 14);
      }
    }
    // Night sends the herd to the treeline: they run for the edge and go.
    if (night) {
      for (const deer of s.deer) {
        if (deer.hp <= 0) continue;
        if (deer.state !== 'flee') {
          deer.state = 'flee';
          deer.stateT = 0;
        }
      }
    }

    for (const deer of s.deer) {
      if (deer.hp <= 0) continue;
      if (deer.flash > 0) deer.flash = Math.max(0, deer.flash - dt * 3);
      deer.stateT += dt;
      deer.headDown += dt * 0.7;
      const d = gap(deer.x, deer.y, p.x, p.y);

      if (deer.state === 'graze') {
        // A survivor too close startles the herd into a short alarm.
        if (d < DEER_FLEE_RADIUS) {
          deer.state = 'alert';
          deer.stateT = 0;
          continue;
        }
        const wd = gap(deer.x, deer.y, deer.wanderX, deer.wanderY);
        if (wd > 12) {
          const a = Math.atan2(deer.wanderY - deer.y, deer.wanderX - deer.x);
          deer.x += Math.cos(a) * DEER_GRAZE_SPEED * dt;
          deer.y += Math.sin(a) * DEER_GRAZE_SPEED * dt;
          deer.dirX = Math.cos(a);
          deer.dirY = Math.sin(a);
        } else if (world.rng.chance(dt * 0.25)) {
          pickWander(deer);
        }
      } else if (deer.state === 'alert') {
        // Frozen, ears up, deciding whether to run.
        if (d > DEER_FLEE_RADIUS + 30) {
          deer.state = 'graze';
          deer.stateT = 0;
        } else if (deer.stateT > 0.45) {
          deer.state = 'flee';
          deer.stateT = 0;
        }
      } else if (deer.state === 'flee') {
        // Away from the survivor — or, at night, away from the valley.
        const away = night
          ? Math.atan2(deer.y - WORLD_HEIGHT / 2, deer.x - WORLD_WIDTH / 2)
          : Math.atan2(deer.y - p.y, deer.x - p.x);
        deer.x += Math.cos(away) * DEER_FLEE_SPEED * dt;
        deer.y += Math.sin(away) * DEER_FLEE_SPEED * dt;
        deer.dirX = Math.cos(away);
        deer.dirY = Math.sin(away);
        // Back to grazing once the danger is far behind, in daylight.
        if (!night && d > DEER_FLEE_RADIUS * 2.2 && deer.stateT > 2.2) {
          deer.state = 'graze';
          deer.stateT = 0;
          pickWander(deer);
        }
        // A deer that reaches the world's edge is gone for good.
        if (deer.x < 55 || deer.x > WORLD_WIDTH - 55 || deer.y < 55 || deer.y > WORLD_HEIGHT - 55) {
          deer.hp = 0;
        }
      }

      // A hard hit knocks the deer sideways.
      if (deer.knockX !== 0 || deer.knockY !== 0) {
        deer.x += deer.knockX * dt;
        deer.y += deer.knockY * dt;
        deer.knockX *= 0.86;
        deer.knockY *= 0.86;
        if (Math.abs(deer.knockX) < 4) deer.knockX = 0;
        if (Math.abs(deer.knockY) < 4) deer.knockY = 0;
      }
      deer.x = clampEdge(deer.x, 30, WORLD_WIDTH - 30);
      deer.y = clampEdge(deer.y, 30, WORLD_HEIGHT - 30);
    }

    // The dead and the departed leave the field.
    s.deer = s.deer.filter((deer) => deer.hp > 0);
    return [];
  }

  return { step, reset };
}
