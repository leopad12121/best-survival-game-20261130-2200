// The survivor: walking, gathering, crafting, eating and fighting.
// Every action reads the same input shape the controls build each
// frame: a move direction, the mouse's world position, and one-shot
// presses (action, eat, craft, rest). It returns events for the
// main loop (sounds, announcements, win/lose).

import {
  ATTACK_COOLDOWN, BERRY_HEAL, BERRY_HUNGER, CHOP_TIME, COST_CAMPFIRE,
  COST_SHELTER, COST_TORCH, DEER_HIDE, DEER_MEAT, DEER_SCORE,
  FIRE_FUEL_MAX, FIRE_FUEL_PER_WOOD,
  FIRE_HEAL_PER_SECOND, FISH_HEAL, FISH_HUNGER, HUNGER_DRAIN_SECONDS,
  MEAT_HEAL, MEAT_HUNGER, MINE_TIME, PICK_TIME, PLAYER_ATTACK_ARC,
  PLAYER_ATTACK_RANGE, PLAYER_REACH, PLAYER_SPEED, REST_HEAL,
  REST_HUNGER_COST, SHELTER_HEAL_PER_SECOND, STARVING_DAMAGE_PER_SECOND,
  TORCH_DURATION, WORLD_HEIGHT, WORLD_WIDTH,
} from './settings.js';
import { isNight } from './world.js';

function dist2(ax, ay, bx, by) {
  return (ax - bx) ** 2 + (ay - by) ** 2;
}

function nearest(list, x, y, maxDist) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const item of list) {
    const d = dist2(item.x, item.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

function nearFire(s, x, y, radius) {
  for (const fire of s.fires) {
    if (dist2(fire.x, fire.y, x, y) < radius * radius) return fire;
  }
  return null;
}

function nearShelter(s, x, y) {
  for (const shelter of s.shelters) {
    if (dist2(shelter.x, shelter.y, x, y) < 78 * 78) return shelter;
  }
  return null;
}

export function createPlayer() {
  const work = {
    actionTarget: null,
    actionKind: null,
    actionTime: 0,
    attackCd: 0,
    feedCd: 0,
  };

  function reset() {
    work.actionTarget = null;
    work.actionKind = null;
    work.actionTime = 0;
    work.attackCd = 0;
    work.feedCd = 0;
  }

  /** Feed the nearest campfire a log: wood in, firelight out. */
  function feedFire(s, world) {
    const fire = nearest(s.fires, s.player.x, s.player.y, PLAYER_REACH + 30);
    if (!fire) {
      world.popup(s.player.x, s.player.y - 30, 'No campfire near enough to feed', '#ffb0a0');
      return { type: 'denied' };
    }
    if (s.inv.wood < 1) {
      world.popup(s.player.x, s.player.y - 30, 'No wood — chop a tree first', '#ffb0a0');
      return { type: 'denied' };
    }
    if (fire.fuel >= FIRE_FUEL_MAX) {
      world.popup(fire.x, fire.y - 30, 'The fire already burns bright', '#ffd27a');
      return { type: 'denied' };
    }
    s.inv.wood -= 1;
    fire.fuel = Math.min(FIRE_FUEL_MAX, fire.fuel + FIRE_FUEL_PER_WOOD);
    // A fed fire stops warning: the low-fuel alarm is per fire, per
    // burn-down, and feeding it clears it until it runs low again.
    fire.warned = false;
    world.burst(fire.x, fire.y - 6, '#ffb347', 10, 110);
    world.popup(fire.x, fire.y - 30, 'Fire fed — it burns on', '#ffd27a');
    return { type: 'feed', fire };
  }

  function tryCraft(s, kind, world) {
    const cost = kind === 'campfire' ? COST_CAMPFIRE : kind === 'shelter' ? COST_SHELTER : COST_TORCH;
    if (s.inv.wood < cost.wood || s.inv.stone < cost.stone) {
      world.popup(s.player.x, s.player.y - 30, 'Not enough resources', '#ffb0a0');
      return { type: 'denied' };
    }
    s.inv.wood -= cost.wood;
    s.inv.stone -= cost.stone;
    const p = s.player;
    const angle = p.dirY === 0 && p.dirX === 0 ? -Math.PI / 2 : Math.atan2(p.dirY, p.dirX);
    // Build just ahead of the survivor, but never outside the valley:
    // the old fixed offset could plant a campfire past the world's edge.
    const x = Math.min(WORLD_WIDTH - 40, Math.max(40, p.x + Math.cos(angle) * 52));
    const y = Math.min(WORLD_HEIGHT - 40, Math.max(40, p.y + Math.sin(angle) * 52));
    if (kind === 'campfire') {
      s.fires.push({ x, y, born: s.elapsed, fuel: FIRE_FUEL_MAX });
      s.built += 1;
      world.burst(x, y, '#ffb347', 18, 120);
      world.popup(x, y - 26, 'Campfire built!', '#ffd27a');
      return { type: 'craft', kind };
    }
    if (kind === 'shelter') {
      s.shelters.push({ x, y, born: s.elapsed });
      s.built += 1;
      world.popup(x, y - 26, 'Shelter built!', '#ffd27a');
      return { type: 'craft', kind };
    }
    s.torches.push({ x: p.x, y: p.y, born: s.elapsed });
    p.torchUntil = s.elapsed + TORCH_DURATION;
    s.built += 1;
    world.popup(p.x, p.y - 30, `Torch lit — ${TORCH_DURATION} s of light`, '#ffd27a');
    return { type: 'craft', kind };
  }

  function eat(s, world) {
    const p = s.player;
    // Eating at full belly and full health wastes food: keep it for
    // the night, when it is worth something.
    if (p.hunger >= 100 && p.hp >= 100 && (s.inv.berry > 0 || s.inv.meat > 0)) {
      world.popup(p.x, p.y - 30, 'Already full — save it for later', '#ffd27a');
      return { type: 'denied' };
    }
    if (s.inv.berry > 0) {
      s.inv.berry -= 1;
      p.hunger = Math.min(100, p.hunger + BERRY_HUNGER);
      p.hp = Math.min(100, p.hp + BERRY_HEAL);
      world.popup(p.x, p.y - 30, '+berry  yum', '#ff9db1');
      world.burst(p.x, p.y - 8, '#ff9db1', 8, 60);
      return { type: 'eat', food: 'berry' };
    }
    // A fresh-caught fish eats like a good meal, straight from the pond.
    if (s.inv.fish > 0) {
      s.inv.fish -= 1;
      p.hunger = Math.min(100, p.hunger + FISH_HUNGER);
      p.hp = Math.min(100, p.hp + FISH_HEAL);
      world.popup(p.x, p.y - 30, '+fish — fresh catch', '#7ab8e8');
      world.burst(p.x, p.y - 8, '#7ab8e8', 8, 60);
      return { type: 'eat', food: 'fish' };
    }
    if (s.inv.meat > 0) {
      s.inv.meat -= 1;
      p.hunger = Math.min(100, p.hunger + MEAT_HUNGER);
      p.hp = Math.min(100, p.hp + MEAT_HEAL);
      world.popup(p.x, p.y - 30, '+cooked meat', '#ffb27a');
      return { type: 'eat', food: 'meat' };
    }
    world.popup(p.x, p.y - 30, 'Nothing to eat — pick berries', '#ffb0a0');
    return { type: 'denied' };
  }

  function swingAt(s, world, aimX, aimY) {
    const p = s.player;
    if (work.attackCd > 0) return null;
    work.attackCd = ATTACK_COOLDOWN;
    p.swing = 1;
    p.swingAngle = Math.atan2(aimY - p.y, aimX - p.x);
    let hit = null;
    for (const wolf of s.wolves) {
      if (wolf.hp <= 0) continue;
      const d = Math.sqrt(dist2(wolf.x, wolf.y, p.x, p.y));
      if (d > PLAYER_ATTACK_RANGE + 15) continue;
      const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      let diff = Math.abs(a - p.swingAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < PLAYER_ATTACK_ARC) {
        hit = wolf;
        break;
      }
    }
    if (!hit) {
      // No wolf in reach: a deer in the same arc is fair game too.
      // Deer take two hits and drop the same meat and hide a wolf does.
      for (const deer of s.deer) {
        if (deer.hp <= 0) continue;
        const d = Math.sqrt(dist2(deer.x, deer.y, p.x, p.y));
        if (d > PLAYER_ATTACK_RANGE + 15) continue;
        const a = Math.atan2(deer.y - p.y, deer.x - p.x);
        let diff = Math.abs(a - p.swingAngle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < PLAYER_ATTACK_ARC) {
          hit = deer;
          break;
        }
      }
    }
    if (!hit) return { type: 'swing' };
    hit.hp -= 1;
    hit.flash = 0.25;
    // One distance, computed once: the knockback direction is the
    // unit vector from survivor to the thing that was hit.
    const d = Math.max(1, Math.sqrt(dist2(hit.x, hit.y, p.x, p.y)));
    hit.knockX = ((hit.x - p.x) / d) * 190;
    hit.knockY = ((hit.y - p.y) / d) * 190;
    world.burst(hit.x, hit.y, '#e8e8e8', 10, 140);
    if (hit.hp <= 0) {
      // Deer carry a headDown phase no wolf has: that is how the axe
      // tells its prey apart. A deer pays less score, same supper.
      if (hit.headDown !== undefined) {
        s.inv.meat += DEER_MEAT;
        s.inv.hide += DEER_HIDE;
        s.score += DEER_SCORE;
        world.popup(hit.x, hit.y - 24, `+${DEER_MEAT} meat  +${DEER_HIDE} hide — deer hunted`, '#ffd27a');
        return { type: 'deerDie', deer: hit };
      }
      s.kills += 1;
      s.inv.meat += 2;
      s.inv.hide += 1;
      s.score += 100;
      world.popup(hit.x, hit.y - 24, '+2 meat  +1 hide', '#ffd27a');
      return { type: 'wolfDie', wolf: hit };
    }
    if (hit.headDown !== undefined) return { type: 'hit', deer: hit };
    return { type: 'hit', wolf: hit };
  }

  /** One fixed step of the survivor. Returns events. */
  function step(s, world, input, dt) {
    const p = s.player;
    const events = [];
    if (work.attackCd > 0) work.attackCd -= dt;
    if (work.feedCd > 0) work.feedCd -= dt;
    if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * 3.2);

    // Hunger always ticks; an empty belly eats health.
    p.hunger = Math.max(0, p.hunger - (100 / HUNGER_DRAIN_SECONDS) * dt);
    if (p.hunger <= 0) {
      p.hp -= STARVING_DAMAGE_PER_SECOND * dt;
      if (Math.floor(s.elapsed * 2) !== Math.floor((s.elapsed - dt) * 2)) {
        world.popup(p.x, p.y - 30, 'Starving!', '#ff8a7a');
      }
    }
    // Firelight and shelter mend the survivor.
    if (nearFire(s, p.x, p.y, 150)) p.hp = Math.min(100, p.hp + FIRE_HEAL_PER_SECOND * dt);
    if (nearShelter(s, p.x, p.y)) p.hp = Math.min(100, p.hp + SHELTER_HEAL_PER_SECOND * dt);
    if (p.hp <= 0) {
      s.over = true;
      return [{ type: 'over' }];
    }

    // Movement: walk where the keys point, face where the mouse is.
    const mx = input.moveX;
    const my = input.moveY;
    const len = Math.hypot(mx, my);
    p.moving = len > 0.1;
    if (p.moving) {
      const nx = p.x + (mx / len) * PLAYER_SPEED * dt;
      const ny = p.y + (my / len) * PLAYER_SPEED * dt;
      p.x = Math.min(WORLD_WIDTH - 40, Math.max(40, nx));
      p.y = Math.min(WORLD_HEIGHT - 40, Math.max(40, ny));
    }
    const aimDx = input.aimX - p.x;
    const aimDy = input.aimY - p.y;
    if (Math.hypot(aimDx, aimDy) > 12) {
      p.dirX = aimDx / Math.hypot(aimDx, aimDy);
      p.dirY = aimDy / Math.hypot(aimDx, aimDy);
    }

    if (input.eat) events.push(eat(s, world));
    if (input.feed && work.feedCd <= 0) {
      work.feedCd = 0.5;
      events.push(feedFire(s, world));
    }
    if (input.craft === 'campfire') events.push(tryCraft(s, 'campfire', world));
    if (input.craft === 'shelter') events.push(tryCraft(s, 'shelter', world));
    if (input.craft === 'torch') events.push(tryCraft(s, 'torch', world));

    // Rest in a shelter: sleep through the night, wake hungry but healed.
    if (input.rest && nearShelter(s, p.x, p.y) && isNight(s.time)) {
      const skip = 90 - s.time;
      s.time = 0;
      s.day += 1;
      p.hunger = Math.max(5, p.hunger - REST_HUNGER_COST);
      p.hp = Math.min(100, p.hp + REST_HEAL);
      s.wolves = [];
      events.push({ type: 'rest', day: s.day, skipped: skip });
      if (s.day > 3) {
        s.won = true;
        events.push({ type: 'win' });
        return events;
      }
      events.push({ type: 'day', day: s.day });
      return events;
    }

    // The held action: gather what is near, or swing at what is not.
    if (input.action) {
      const tree = nearest(s.trees, p.x, p.y, PLAYER_REACH);
      const rock = nearest(s.rocks, p.x, p.y, PLAYER_REACH);
      const bush = nearest(s.bushes.filter((b) => b.berries > 0), p.x, p.y, PLAYER_REACH);
      const wolf = nearest(s.wolves.filter((w) => w.hp > 0), p.x, p.y, PLAYER_ATTACK_RANGE);
      const target = tree ?? rock ?? bush;
      if (wolf && (!target || dist2(wolf.x, wolf.y, p.x, p.y) < dist2(target.x, target.y, p.x, p.y))) {
        const ev = swingAt(s, world, input.aimX, input.aimY);
        if (ev) events.push(ev);
        work.actionTarget = null;
      } else if (target) {
        const kind = target.kind;
        if (work.actionTarget !== target || work.actionKind !== kind) {
          work.actionTarget = target;
          work.actionKind = kind;
          work.actionTime = 0;
        }
        work.actionTime += dt;
        p.swing = Math.max(p.swing, 0.6);
        p.swingAngle = Math.atan2(target.y - p.y, target.x - p.x);
        const need = kind === 'tree' ? CHOP_TIME : kind === 'rock' ? MINE_TIME : PICK_TIME;
        if (work.actionTime >= need) {
          work.actionTime = 0;
          work.actionTarget = null;
          if (kind === 'tree') {
            target.hp -= 1;
            s.inv.wood += 1;
            s.gathered += 1;
            s.score += 5;
            world.burst(target.x, target.y + 10, '#c98f4a', 10, 130);
            world.popup(target.x, target.y - 34, '+1 wood', '#ffd27a');
            events.push({ type: 'chop', target });
            if (target.hp <= 0) {
              s.trees = s.trees.filter((t) => t !== target);
              world.burst(target.x, target.y, '#8a6a3a', 22, 170);
              world.popup(target.x, target.y - 44, '+1 wood — tree felled', '#ffd27a');
              s.inv.wood += 1;
              s.score += 10;
            }
          } else if (kind === 'rock') {
            target.hp -= 1;
            s.inv.stone += 1;
            s.gathered += 1;
            s.score += 5;
            world.burst(target.x, target.y, '#b8b8b8', 8, 120);
            world.popup(target.x, target.y - 30, '+1 stone', '#d8d8d8');
            events.push({ type: 'mine', target });
            if (target.hp <= 0) {
              s.rocks = s.rocks.filter((r) => r !== target);
              s.score += 10;
              world.popup(target.x, target.y - 40, 'Rock broken', '#d8d8d8');
            }
          } else {
            target.berries -= 1;
            s.inv.berry += 1;
            s.gathered += 1;
            s.score += 5;
            world.burst(target.x, target.y - 6, '#ff9db1', 8, 90);
            world.popup(target.x, target.y - 30, '+1 berry', '#ff9db1');
            events.push({ type: 'pick', target });
          }
        }
      } else {
        // Nothing to gather: a swing at the air, for the wolves' sake.
        const ev = swingAt(s, world, input.aimX, input.aimY);
        if (ev) events.push(ev);
        work.actionTarget = null;
      }
    } else {
      work.actionTarget = null;
      work.actionTime = 0;
    }
    return events;
  }

  return { step, reset };
}
