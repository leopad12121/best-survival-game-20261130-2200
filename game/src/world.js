// The world: one seeded valley, its terrain painted once to an
// offscreen canvas, and the state every other module reads and
// writes. The clock, the weather and the regrowing bushes live here;
// the player and the wolves move in their own modules.

import {
  BUSH_BERRIES, DAY_LENGTH, FIRE_FUEL_DRAIN_PER_SECOND, FIRE_FUEL_LOW,
  NIGHT_START, RAIN_FUEL_MULTIPLIER, WORLD_BUSHES, WORLD_FLOWERS,
  WORLD_HEIGHT, WORLD_ROCKS, WORLD_TREES, WORLD_WIDTH,
} from './settings.js';
import { createRandom } from './rng.js';

export const EVENT_DAY = 'day';
export const EVENT_NIGHT = 'night';
export const EVENT_WIN = 'win';
export const EVENT_OVER = 'over';

export const POND = { x: 1980, y: 420, rx: 260, ry: 150 };
const CLEARING = { x: 1280, y: 960, r: 260 };

function farFromPondAndClearing(x, y) {
  const pond = ((x - POND.x) / POND.rx) ** 2 + ((y - POND.y) / POND.ry) ** 2;
  const clearing = ((x - CLEARING.x) ** 2 + (y - CLEARING.y) ** 2) ** 0.5;
  return pond > 1.35 && clearing > 170;
}

/** Light level 0..1 for a time-of-day in seconds: bright day, dusk, dark night, dawn. */
export function lightLevel(time) {
  if (time < 6) return 0.55 + (time / 6) * 0.45;
  if (time < 58) return 1;
  if (time < NIGHT_START) return 1 - ((time - 58) / 8) * 0.55;
  if (time < 72) return 0.45 - ((time - NIGHT_START) / 6) * 0.33;
  if (time < 84) return 0.12;
  return 0.12 + ((time - 84) / 6) * 0.43;
}

export function isNight(time) {
  return time >= NIGHT_START;
}

function clockText(time) {
  const hours = 6 + (time / DAY_LENGTH) * 18;
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function paintTerrain(rng) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_WIDTH;
  canvas.height = WORLD_HEIGHT;
  const g = canvas.getContext('2d');
  g.fillStyle = '#5d8a3c';
  g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // Mottled meadow: hundreds of soft patches in close greens.
  const greens = ['#679a44', '#547f36', '#6f9f4a', '#4e7a33', '#7aa653'];
  for (let i = 0; i < 900; i += 1) {
    g.fillStyle = greens[Math.floor(rng.next() * greens.length)];
    g.globalAlpha = 0.16 + rng.next() * 0.22;
    const r = 18 + rng.next() * 70;
    g.beginPath();
    g.ellipse(rng.range(0, WORLD_WIDTH), rng.range(0, WORLD_HEIGHT), r, r * 0.62, rng.range(0, 3), 0, Math.PI * 2);
    g.fill();
  }
  // Worn dirt clearings where the survivor makes camp.
  g.globalAlpha = 1;
  for (const spot of [{ x: 1280, y: 960, r: 240 }, { x: 620, y: 420, r: 130 }, { x: 2050, y: 1450, r: 150 }]) {
    const grad = g.createRadialGradient(spot.x, spot.y, 10, spot.x, spot.y, spot.r);
    grad.addColorStop(0, 'rgba(150, 118, 72, 0.85)');
    grad.addColorStop(1, 'rgba(150, 118, 72, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
    g.fill();
  }
  // The pond, with a sandy rim and a shimmer.
  g.fillStyle = '#c9b078';
  g.beginPath();
  g.ellipse(POND.x, POND.y, POND.rx + 16, POND.ry + 12, 0, 0, Math.PI * 2);
  g.fill();
  const water = g.createRadialGradient(POND.x, POND.y, 20, POND.x, POND.y, POND.rx);
  water.addColorStop(0, '#4f8fb5');
  water.addColorStop(1, '#2f6a8f');
  g.fillStyle = water;
  g.beginPath();
  g.ellipse(POND.x, POND.y, POND.rx, POND.ry, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 3;
  for (let i = 0; i < 5; i += 1) {
    g.beginPath();
    g.ellipse(POND.x, POND.y, 40 + rng.next() * 180, 22 + rng.next() * 90, 0, rng.next() * 3, rng.next() * 2 + 0.5);
    g.stroke();
  }
  // Grass tufts and wildflowers, baked into the ground.
  for (let i = 0; i < 2600; i += 1) {
    const x = rng.range(0, WORLD_WIDTH);
    const y = rng.range(0, WORLD_HEIGHT);
    g.strokeStyle = rng.next() < 0.5 ? 'rgba(60,110,40,0.7)' : 'rgba(140,180,90,0.7)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rng.range(-4, 4), y - 7 - rng.next() * 5);
    g.stroke();
  }
  for (let i = 0; i < WORLD_FLOWERS; i += 1) {
    const x = rng.range(60, WORLD_WIDTH - 60);
    const y = rng.range(60, WORLD_HEIGHT - 60);
    g.fillStyle = ['#e86a8a', '#f2d54b', '#e8e8e8', '#b678e8'][Math.floor(rng.next() * 4)];
    for (let p = 0; p < 5; p += 1) {
      const a = (p / 5) * Math.PI * 2;
      g.beginPath();
      g.arc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#f2a541';
    g.beginPath();
    g.arc(x, y, 2.5, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  return canvas;
}

function scatter(rng, count, minEdge) {
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard < count * 40) {
    guard += 1;
    const x = rng.range(minEdge, WORLD_WIDTH - minEdge);
    const y = rng.range(minEdge, WORLD_HEIGHT - minEdge);
    if (!farFromPondAndClearing(x, y)) continue;
    if (spots.some((s) => (s.x - x) ** 2 + (s.y - y) ** 2 < 62 * 62)) continue;
    spots.push({ x, y });
  }
  return spots;
}

export function createWorld(seed) {
  const rng = createRandom(seed);
  const world = {
    seed,
    rng,
    state: null,
    terrain: null,
  };

  function reset(nextSeed) {
    const s = nextSeed === undefined ? seed : nextSeed;
    world.seed = s;
    // Reuse the same generator object: creatures hold `world`, not a
    // snapshot of the rng, so reseeding in place keeps every draw
    // after a reset on the same deterministic stream.
    world.rng.reseed(s);
    const r = world.rng;
    const trees = scatter(r, WORLD_TREES, 70).map((p) => ({
      ...p, kind: 'tree', hp: 3, sway: r.range(0, Math.PI * 2), size: r.range(0.85, 1.25),
    }));
    const rocks = scatter(r, WORLD_ROCKS, 70).map((p) => ({
      ...p, kind: 'rock', hp: 3, size: r.range(0.8, 1.3),
    }));
    const bushes = scatter(r, WORLD_BUSHES, 70).map((p) => ({
      ...p, kind: 'bush', berries: BUSH_BERRIES, regrow: 0,
    }));
    world.terrain = paintTerrain(createRandom(s + 101));
    world.state = {
      time: 8,
      day: 1,
      wasNight: false,
      player: {
        x: CLEARING.x, y: CLEARING.y, dirX: 0, dirY: 1,
        hp: 100, hunger: 100, swing: 0, swingAngle: 0, hurt: 0, moving: false,
        torchUntil: 0,
      },
      inv: { wood: 0, stone: 0, berry: 0, meat: 0, hide: 0, fish: 0 },
      trees, rocks, bushes,
      fires: [], shelters: [], torches: [],
      wolves: [],
      deer: [],
      particles: [], popups: [],
      rain: { active: false, until: 0, nextAt: 38 + r.next() * 30, drops: [] },
      clouds: [],
      fireflies: [],
      score: 0, kills: 0, gathered: 0, built: 0,
      objective: 'Gather wood and stone — build a campfire before nightfall',
      shake: 0, flash: 0, danger: 0,
      over: false, won: false,
      elapsed: 0,
    };
    for (let i = 0; i < 6; i += 1) {
      world.state.clouds.push({
        x: r.range(0, WORLD_WIDTH), y: r.range(0, WORLD_HEIGHT),
        rx: r.range(180, 320), ry: r.range(90, 150), speed: r.range(6, 14),
      });
    }
    return world.state;
  }

  /** Advance the clock, the weather and the regrowing bushes. Returns events. */
  function step(dt) {
    const s = world.state;
    if (s.over || s.won) return [];
    const events = [];
    s.elapsed += dt;
    s.time += dt;
    if (s.time >= DAY_LENGTH) {
      s.time -= DAY_LENGTH;
      s.day += 1;
      events.push({ type: EVENT_DAY, day: s.day });
      if (s.day > 3) {
        s.won = true;
        events.push({ type: EVENT_WIN });
        return events;
      }
    }
    const nightNow = isNight(s.time);
    if (nightNow && !s.wasNight) {
      events.push({ type: EVENT_NIGHT, day: s.day });
      // Fireflies rise with the dark, near the player.
      for (let i = 0; i < 26; i += 1) {
        s.fireflies.push({
          x: s.player.x + world.rng.range(-320, 320),
          y: s.player.y + world.rng.range(-240, 240),
          phase: world.rng.range(0, Math.PI * 2),
        });
      }
    }
    if (!nightNow && s.wasNight) s.fireflies = [];
    s.wasNight = nightNow;

    // Rain comes and goes on its own schedule.
    const rain = s.rain;
    if (!rain.active && s.elapsed > rain.nextAt) {
      rain.active = true;
      rain.until = s.elapsed + 10 + world.rng.next() * 8;
    } else if (rain.active && s.elapsed > rain.until) {
      rain.active = false;
      rain.nextAt = s.elapsed + 40 + world.rng.next() * 40;
      rain.drops = [];
    }
    if (rain.active) {
      while (rain.drops.length < 90) {
        rain.drops.push({
          x: s.player.x + world.rng.range(-700, 700),
          y: s.player.y + world.rng.range(-420, 420),
          speed: world.rng.range(520, 760),
        });
      }
      for (const drop of rain.drops) {
        drop.y += drop.speed * dt;
        drop.x -= drop.speed * 0.22 * dt;
        if (drop.y > s.player.y + 420) {
          drop.y = s.player.y - 420;
          drop.x = s.player.x + world.rng.range(-700, 700);
        }
      }
    }

    // Clouds drift; berries grow back in daylight.
    for (const cloud of s.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x - cloud.rx > WORLD_WIDTH) cloud.x = -cloud.rx;
    }
    // Campfires burn down: an unfed fire dies, and the dark comes back.
    // Rain soaks the wood, so a fire burns faster in a shower; and a
    // fire warns once when it runs low, so the night never takes it
    // silently — feed it wood (F) before it goes out.
    const fuelDrain = FIRE_FUEL_DRAIN_PER_SECOND * (s.rain.active ? RAIN_FUEL_MULTIPLIER : 1);
    for (const fire of [...s.fires]) {
      fire.fuel -= fuelDrain * dt;
      if (fire.fuel <= FIRE_FUEL_LOW && !fire.warned) {
        fire.warned = true;
        popup(fire.x, fire.y - 30, 'The campfire burns low — feed it wood (F)', '#ffb347');
      }
      if (fire.fuel <= 0) {
        s.fires = s.fires.filter((f) => f !== fire);
        popup(fire.x, fire.y - 30, 'The campfire dies — feed it wood (F)', '#ffb0a0');
        events.push({ type: 'fireOut', fire });
      }
    }
    if (!nightNow) {
      for (const bush of s.bushes) {
        if (bush.berries < BUSH_BERRIES) {
          bush.regrow += dt;
          if (bush.regrow > 18) {
            bush.regrow = 0;
            bush.berries += 1;
          }
        }
      }
    }

    // Particles and popups age out.
    for (const p of s.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
    }
    s.particles = s.particles.filter((p) => p.life > 0);
    for (const pop of s.popups) {
      pop.y -= 26 * dt;
      pop.life -= dt;
    }
    s.popups = s.popups.filter((p) => p.life > 0);
    if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 2.2);
    if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 1.6);
    if (s.player.hurt > 0) s.player.hurt = Math.max(0, s.player.hurt - dt * 2);
    return events;
  }

  function burst(x, y, color, count, speed) {
    const s = world.state;
    for (let i = 0; i < count; i += 1) {
      const a = world.rng.range(0, Math.PI * 2);
      const v = world.rng.range(speed * 0.3, speed);
      s.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        gravity: 320, life: world.rng.range(0.35, 0.8), maxLife: 0.8,
        color, size: world.rng.range(2, 5),
      });
    }
  }

  function popup(x, y, text, color) {
    world.state.popups.push({ x, y, text, color: color ?? '#ffffff', life: 1.1 });
  }

  function objectiveFor(s) {
    if (s.won) return 'You survived the long night — Emberfall is yours';
    if (s.over) return 'The wild claims another survivor';
    if (s.fires.length === 0 && s.inv.wood + s.inv.stone < 8) return 'Gather wood and stone — build a campfire before nightfall';
    if (s.fires.length === 0) return 'Press 1 to build a campfire';
    if (s.shelters.length === 0) return 'Build a shelter (2) to rest and heal — or hunt the wolves';
    if (isNight(s.time)) return 'Night: stay in the firelight, the wolves circle outside it';
    return 'Daylight: gather, eat, and ready yourself for the night';
  }

  reset(seed);
  return {
    get state() { return world.state; },
    get terrain() { return world.terrain; },
    get rng() { return world.rng; },
    seed: world.seed,
    reset, step, burst, popup,
    lightLevel: () => lightLevel(world.state.time),
    clockText: () => clockText(world.state.time),
    objectiveFor,
  };
}
