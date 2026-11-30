// The wolves: the night's threat. They den at the world's edge,
// hunt only after dark, and will not cross a campfire's light —
// so the fire you built is both your lamp and your wall. A wolf
// stalks, lunges, bites, and can be driven off or killed for meat
// and hide. All of it runs on the world's seeded random, so a
// staged screenshot replays exactly.

import {
  FIRE_LIGHT_RADIUS, WOLF_AVOID_FIRE, WOLF_BITE_DAMAGE, WOLF_HEALTH,
  WOLF_LUNGE_SPEED, WOLF_MAX_SPEED, WOLF_RADIUS, WOLF_SPEED,
  WOLF_SPEED_PER_DAY, WORLD_HEIGHT, WORLD_WIDTH,
} from './settings.js';
import { isNight } from './world.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearFire(s, x, y, radius) {
  for (const fire of s.fires) {
    if (dist(fire.x, fire.y, x, y) < radius) return fire;
  }
  return null;
}

export function createCreatures(world) {
  function spawnWolf(s, nearPlayer) {
    const p = s.player;
    const angle = world.rng.range(0, Math.PI * 2);
    const radius = nearPlayer ? world.rng.range(420, 560) : world.rng.range(700, 900);
    const x = Math.min(WORLD_WIDTH - 60, Math.max(60, p.x + Math.cos(angle) * radius));
    const y = Math.min(WORLD_HEIGHT - 60, Math.max(60, p.y + Math.sin(angle) * radius));
    s.wolves.push({
      x, y, hp: WOLF_HEALTH, state: 'stalk', stateT: 0,
      biteCd: 0, flash: 0, knockX: 0, knockY: 0,
      howled: false, dirX: 0, dirY: 1,
    });
  }

  /** One fixed step for every wolf. Returns events (bites, howls). */
  function step(s, dt) {
    const events = [];
    const p = s.player;
    const night = isNight(s.time);

    // At nightfall the pack comes: up to one wolf per day survived, plus one.
    if (night && s.wolves.filter((w) => w.hp > 0).length < Math.min(5, s.day + 1)) {
      if (world.rng.chance(dt * 0.5)) spawnWolf(s, false);
    }
    // Dawn sends the living wolves back to the treeline.
    if (!night) {
      for (const wolf of s.wolves) {
        if (wolf.state !== 'flee') {
          wolf.state = 'flee';
          wolf.stateT = 0;
        }
      }
    }

    for (const wolf of s.wolves) {
      if (wolf.hp <= 0) continue;
      if (wolf.flash > 0) wolf.flash = Math.max(0, wolf.flash - dt * 3);
      if (wolf.biteCd > 0) wolf.biteCd -= dt;
      wolf.stateT += dt;
      const d = dist(wolf.x, wolf.y, p.x, p.y);
      const fire = nearFire(s, wolf.x, wolf.y, WOLF_AVOID_FIRE);

      if (wolf.state === 'flee') {
        // Run for the nearest edge and vanish there.
        const cx = WORLD_WIDTH / 2;
        const cy = WORLD_HEIGHT / 2;
        const away = Math.atan2(wolf.y - cy, wolf.x - cx);
        wolf.x += Math.cos(away) * WOLF_SPEED * 1.2 * dt;
        wolf.y += Math.sin(away) * WOLF_SPEED * 1.2 * dt;
        wolf.dirX = Math.cos(away);
        wolf.dirY = Math.sin(away);
        if (wolf.x < 50 || wolf.x > WORLD_WIDTH - 50 || wolf.y < 50 || wolf.y > WORLD_HEIGHT - 50) {
          wolf.hp = 0;
        }
        continue;
      }

      // A wolf that is howling is warning you: it is about to lunge.
      if (wolf.state === 'stalk') {
        // The pack grows bolder as the nights pass: each day survived
        // makes the wolves a little faster, to a cap.
        const speed = Math.min(WOLF_MAX_SPEED, WOLF_SPEED + (s.day - 1) * WOLF_SPEED_PER_DAY);
        if (!wolf.howled && d < 420) {
          wolf.howled = true;
          events.push({ type: 'howl', wolf });
        }
        // The firelight holds them: a wolf close to a fire circles its
        // edge instead of closing in, so the fire is both lamp and wall.
        if (fire) {
          const around = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + dt * 0.9;
          const r = FIRE_LIGHT_RADIUS * 0.95;
          const tx = fire.x + Math.cos(around) * r;
          const ty = fire.y + Math.sin(around) * r;
          wolf.x += (tx - wolf.x) * Math.min(1, dt * 3);
          wolf.y += (ty - wolf.y) * Math.min(1, dt * 3);
          wolf.dirX = Math.cos(around + Math.PI / 2);
          wolf.dirY = Math.sin(around + Math.PI / 2);
        } else {
          const a = Math.atan2(p.y - wolf.y, p.x - wolf.x);
          wolf.x += Math.cos(a) * speed * dt;
          wolf.y += Math.sin(a) * speed * dt;
          wolf.dirX = Math.cos(a);
          wolf.dirY = Math.sin(a);
        }
        if (d < 150 && wolf.stateT > 0.8) {
          wolf.state = 'lunge';
          wolf.stateT = 0;
          events.push({ type: 'lunge', wolf });
        }
      } else if (wolf.state === 'lunge') {
        const a = Math.atan2(p.y - wolf.y, p.x - wolf.x);
        wolf.x += Math.cos(a) * WOLF_LUNGE_SPEED * dt;
        wolf.y += Math.sin(a) * WOLF_LUNGE_SPEED * dt;
        wolf.dirX = Math.cos(a);
        wolf.dirY = Math.sin(a);
        if (d < WOLF_RADIUS + 16 && wolf.biteCd <= 0) {
          wolf.biteCd = 1.1;
          p.hp -= WOLF_BITE_DAMAGE;
          p.hurt = 1;
          s.shake = 0.7;
          s.flash = 0.8;
          wolf.state = 'stalk';
          wolf.stateT = 0;
          events.push({ type: 'bite', wolf, damage: WOLF_BITE_DAMAGE });
          if (p.hp <= 0) {
            s.over = true;
            events.push({ type: 'over' });
          }
        } else if (wolf.stateT > 0.9) {
          wolf.state = 'stalk';
          wolf.stateT = 0;
        }
      }

      // A hard hit knocks the wolf back.
      if (wolf.knockX !== 0 || wolf.knockY !== 0) {
        wolf.x += wolf.knockX * dt;
        wolf.y += wolf.knockY * dt;
        wolf.knockX *= 0.86;
        wolf.knockY *= 0.86;
        if (Math.abs(wolf.knockX) < 4) wolf.knockX = 0;
        if (Math.abs(wolf.knockY) < 4) wolf.knockY = 0;
      }
      wolf.x = Math.min(WORLD_WIDTH - 30, Math.max(30, wolf.x));
      wolf.y = Math.min(WORLD_HEIGHT - 30, Math.max(30, wolf.y));
    }

    // The dead leave the field.
    s.wolves = s.wolves.filter((w) => w.hp > 0 || w.state === 'flee');
    return events;
  }

  return { step, spawnWolf };
}
