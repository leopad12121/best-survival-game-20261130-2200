// The Alpha: a boss wolf that hunts on night 3, and its pack.
//
// A single grey giant, bigger and tougher than any normal wolf, slips
// out of the treeline when night 3 falls. It stalks the survivor,
// rears up to howl — and every howl can call in up to two pack wolves
// (never more than two alive at once). Slay it for a hunter's haul:
// four meat, two hide, and a fat score bonus. The Alpha only ever
// appears once per run, and only if the survivor is awake to meet it:
// sleeping through night 3 in a shelter means missing the fight.
//
// The Alpha and its pack live entirely in this module. They are hit
// by watching the survivor's axe swing (s.player.swing rises to 1
// and s.player.swingAngle points the blow) — the same swing that
// fells trees and normal wolves — so no other module needs to know
// about them. Their bites land the same way a normal wolf's do:
// straight off the survivor's health, with a 'bite' event.

import {
  ALPHA_AVOID_FIRE,
  ALPHA_BITE_DAMAGE,
  ALPHA_HEALTH,
  ALPHA_HIDE,
  ALPHA_HOWL_SECONDS,
  ALPHA_LUNGE_SECONDS,
  ALPHA_LUNGE_SPEED,
  ALPHA_MEAT,
  ALPHA_PACK_HEALTH,
  ALPHA_PACK_SCORE,
  ALPHA_PACK_SPEED,
  ALPHA_RADIUS,
  ALPHA_RECOVER_SECONDS,
  ALPHA_SCORE,
  ALPHA_SPAWN_NIGHT,
  ALPHA_STALK_SPEED,
  ALPHA_HOWL_SUMMON_MAX,
  ALPHA_SUMMON_TOTAL_MAX,
  PLAYER_ATTACK_ARC,
  PLAYER_ATTACK_RANGE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './settings.js';
import { isNight } from './world.js';

export function createAlpha(world) {
  const rng = world.rng;
  let alpha = null;
  let pack = [];
  let spawned = false;
  let summons = 0;
  let prevSwing = 0;

  function reset() {
    alpha = null;
    pack = [];
    spawned = false;
    summons = 0;
    prevSwing = 0;
  }

  function spawnPoint(s) {
    const angle = rng.range(0, Math.PI * 2);
    const dist = 620;
    const x = Math.max(70, Math.min(WORLD_WIDTH - 70, s.player.x + Math.cos(angle) * dist));
    const y = Math.max(70, Math.min(WORLD_HEIGHT - 70, s.player.y + Math.sin(angle) * dist));
    return { x, y };
  }

  function nearestFire(s, x, y) {
    let best = null;
    let bestD = Infinity;
    for (const fire of s.fires) {
      const d = Math.hypot(fire.x - x, fire.y - y);
      if (d < bestD) {
        bestD = d;
        best = fire;
      }
    }
    return best ? { fire: best, d: bestD } : null;
  }

  function moveAwayFromFire(s, w, dt, speed) {
    const near = nearestFire(s, w.x, w.y);
    if (!near || near.d >= ALPHA_AVOID_FIRE) return false;
    const dx = w.x - near.fire.x;
    const dy = w.y - near.fire.y;
    const d = Math.hypot(dx, dy) || 1;
    w.x += (dx / d) * speed * dt;
    w.y += (dy / d) * speed * dt;
    return true;
  }

  function stepWolf(w, s, dt, speed) {
    const p = s.player;
    const dx = p.x - w.x;
    const dy = p.y - w.y;
    const d = Math.hypot(dx, dy) || 1;
    w.x += (dx / d) * speed * dt;
    w.y += (dy / d) * speed * dt;
    w.x = Math.max(30, Math.min(WORLD_WIDTH - 30, w.x));
    w.y = Math.max(30, Math.min(WORLD_HEIGHT - 30, w.y));
    w.angle = Math.atan2(dy, dx);
    return d;
  }

  function tryBite(w, s, events, dt) {
    const p = s.player;
    w.biteCd = Math.max(0, w.biteCd - dt);
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    if (d > 30 || w.biteCd > 0) return;
    p.hp -= ALPHA_BITE_DAMAGE;
    p.hurt = 1;
    w.biteCd = 1.0;
    events.push({ type: 'bite' });
  }

  function summonPack(events) {
    let alive = pack.filter((w) => w.hp > 0).length;
    while (alive < ALPHA_HOWL_SUMMON_MAX && summons < ALPHA_SUMMON_TOTAL_MAX) {
      const a = rng.range(0, Math.PI * 2);
      const d = rng.range(90, 160);
      pack.push({
        x: Math.max(30, Math.min(WORLD_WIDTH - 30, alpha.x + Math.cos(a) * d)),
        y: Math.max(30, Math.min(WORLD_HEIGHT - 30, alpha.y + Math.sin(a) * d)),
        hp: ALPHA_PACK_HEALTH,
        angle: 0,
        biteCd: 0.5,
        hurt: 0,
      });
      summons += 1;
      alive += 1;
    }
    events.push({ type: 'alphaHowl' });
  }

  function swingHits(s, w, radius) {
    const p = s.player;
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d > PLAYER_ATTACK_RANGE + radius) return false;
    const a = Math.atan2(w.y - p.y, w.x - p.x);
    let diff = Math.abs(a - p.swingAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    return diff <= PLAYER_ATTACK_ARC;
  }

  function applySwing(s, events) {
    const p = s.player;
    const fresh = p.swing > prevSwing + 0.05 && p.swing >= 0.6;
    prevSwing = p.swing;
    if (!fresh) return;
    const targets = [];
    if (alpha && alpha.hp > 0) targets.push({ w: alpha, boss: true });
    for (const w of pack) if (w.hp > 0) targets.push({ w, boss: false });
    for (const t of targets) {
      const radius = t.boss ? ALPHA_RADIUS * 0.5 : 0;
      if (!swingHits(s, t.w, radius)) continue;
      t.w.hp -= 1;
      t.w.hurt = 0.25;
      const dx = t.w.x - p.x;
      const dy = t.w.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      t.w.x = Math.max(30, Math.min(WORLD_WIDTH - 30, t.w.x + (dx / d) * 26));
      t.w.y = Math.max(30, Math.min(WORLD_HEIGHT - 30, t.w.y + (dy / d) * 26));
      events.push({ type: 'hit' });
      if (t.w.hp > 0) continue;
      if (t.boss) {
        s.score += ALPHA_SCORE;
        s.inv.meat += ALPHA_MEAT;
        s.inv.hide += ALPHA_HIDE;
        s.kills += 1;
        events.push({ type: 'alphaDie' });
        alpha = null;
      } else {
        s.score += ALPHA_PACK_SCORE;
        s.inv.meat += 2;
        s.inv.hide += 1;
        s.kills += 1;
        events.push({ type: 'wolfDie', wolf: t.w });
        pack = pack.filter((w) => w !== t.w);
      }
    }
  }

  function stepAlpha(s, dt, events) {
    if (!alpha) return;
    const p = s.player;
    alpha.hurt = Math.max(0, alpha.hurt - dt);
    alpha.biteCd = Math.max(0, alpha.biteCd - dt);
    if (alpha.state === 'howl') {
      alpha.timer -= dt;
      if (alpha.timer <= 0) {
        alpha.state = 'lunge';
        alpha.timer = ALPHA_LUNGE_SECONDS;
        alpha.lungeX = p.x;
        alpha.lungeY = p.y;
      }
      return;
    }
    if (alpha.state === 'lunge') {
      const dx = alpha.lungeX - alpha.x;
      const dy = alpha.lungeY - alpha.y;
      const d = Math.hypot(dx, dy) || 1;
      alpha.x += (dx / d) * ALPHA_LUNGE_SPEED * dt;
      alpha.y += (dy / d) * ALPHA_LUNGE_SPEED * dt;
      alpha.angle = Math.atan2(dy, dx);
      alpha.timer -= dt;
      const pd = Math.hypot(p.x - alpha.x, p.y - alpha.y);
      if (pd < 30 && alpha.biteCd <= 0) {
        p.hp -= ALPHA_BITE_DAMAGE;
        p.hurt = 1;
        alpha.biteCd = 1.0;
        events.push({ type: 'bite' });
      }
      if (alpha.timer <= 0) {
        alpha.state = 'recover';
        alpha.timer = ALPHA_RECOVER_SECONDS;
      }
      return;
    }
    if (alpha.state === 'recover') {
      alpha.timer -= dt;
      if (alpha.timer <= 0) alpha.state = 'stalk';
      return;
    }
    // Stalk: close in, circle just out of axe reach, then howl.
    if (moveAwayFromFire(s, alpha, dt, ALPHA_STALK_SPEED)) return;
    const d = stepWolf(alpha, s, dt, ALPHA_STALK_SPEED);
    if (d < 150) {
      // Circle: drift sideways instead of walking into the axe.
      const px = -Math.sin(alpha.angle) * alpha.circle * ALPHA_STALK_SPEED * 0.6 * dt;
      const py = Math.cos(alpha.angle) * alpha.circle * ALPHA_STALK_SPEED * 0.6 * dt;
      alpha.x = Math.max(30, Math.min(WORLD_WIDTH - 30, alpha.x + px));
      alpha.y = Math.max(30, Math.min(WORLD_HEIGHT - 30, alpha.y + py));
    }
    alpha.howlIn -= dt;
    if (alpha.howlIn <= 0) {
      alpha.state = 'howl';
      alpha.timer = ALPHA_HOWL_SECONDS;
      alpha.howlIn = rng.range(7, 11);
      summonPack(events);
    }
  }

  function stepPack(s, dt, events) {
    for (const w of pack) {
      if (w.hp <= 0) continue;
      w.hurt = Math.max(0, w.hurt - dt);
      if (moveAwayFromFire(s, w, dt, ALPHA_PACK_SPEED)) continue;
      stepWolf(w, s, dt, ALPHA_PACK_SPEED);
      tryBite(w, s, events, dt);
    }
  }

  function step(s, dt) {
    const events = [];
    if (!spawned && s.day >= ALPHA_SPAWN_NIGHT && isNight(s.time)) {
      spawned = true;
      const spot = spawnPoint(s);
      alpha = {
        x: spot.x,
        y: spot.y,
        hp: ALPHA_HEALTH,
        state: 'stalk',
        timer: 0,
        howlIn: rng.range(4, 6),
        circle: rng.next() < 0.5 ? -1 : 1,
        angle: 0,
        lungeX: spot.x,
        lungeY: spot.y,
        biteCd: 0,
        hurt: 0,
      };
      events.push({ type: 'alphaHowl' });
    }
    applySwing(s, events);
    stepAlpha(s, dt, events);
    stepPack(s, dt, events);
    return events;
  }

  return { step, reset, alpha: () => alpha, pack: () => pack };
}
