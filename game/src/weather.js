// Weather beyond the rain: fog and storms. Fog rolls in with the
// dawn and the dusk, when the light is already changing, and thins
// out by mid-morning. A storm is a rain shower that turns heavy:
// fires burn down faster under it, and the fog thickens until it
// lifts. The module only reads the clock and the rain the world
// already keeps — it never invents its own weather — and every roll
// comes from the world's seeded random.

import {
  FOG_DAWN_END, FOG_DUSK_START, NIGHT_START, STORM_CHANCE,
  STORM_FUEL_EXTRA_PER_SECOND, STORM_MAX_SECONDS, STORM_MIN_SECONDS,
} from './settings.js';

export function createWeather(world) {
  const storm = {
    active: false,
    until: 0,
    wasRain: false,
    nextBolt: 0,
    flashUntil: 0,
    wind: 6,
  };

  function reset() {
    storm.active = false;
    storm.until = 0;
    storm.wasRain = false;
    storm.nextBolt = 0;
    storm.flashUntil = 0;
    storm.wind = 6;
  }

  /** How thick the fog is right now, 0 for clear air up to 1 for a white-out. */
  function fogLevel(s) {
    let fog = 0;
    // Dawn fog: thick at first light, gone by mid-morning.
    if (s.time < FOG_DAWN_END) fog = Math.max(fog, 1 - s.time / FOG_DAWN_END);
    // Dusk fog: gathering as the light fails toward night.
    if (s.time >= FOG_DUSK_START && s.time < NIGHT_START) {
      fog = Math.max(fog, (s.time - FOG_DUSK_START) / (NIGHT_START - FOG_DUSK_START));
    }
    // Rain haze, and a storm doubles down on it.
    if (s.rain.active) fog = Math.max(fog, storm.active ? 0.85 : 0.3);
    if (storm.active) fog = Math.max(fog, 0.6);
    return Math.min(1, fog);
  }

  /** True while a storm is drowning the valley. */
  function isStorm() {
    return storm.active;
  }

  /** The wind right now: a breeze on a clear day, a gale in a storm. */
  function windSpeed() {
    return storm.wind;
  }

  /** A lightning flash fades over a blink: 1 at the strike, 0 after. */
  function flashLevel(s) {
    if (s.elapsed >= storm.flashUntil) return 0;
    return (storm.flashUntil - s.elapsed) / 0.18;
  }

  /** One fixed step: watch the rain, roll for storms, soak the fires. */
  function step(s, dt) {
    const events = [];
    const rain = s.rain;
    if (rain.active && !storm.wasRain) {
      // A new shower: sometimes it turns into a storm.
      if (world.rng.chance(STORM_CHANCE)) {
        storm.active = true;
        storm.until = s.elapsed + world.rng.range(STORM_MIN_SECONDS, STORM_MAX_SECONDS);
        storm.nextBolt = s.elapsed + world.rng.range(1, 4);
        events.push({ type: 'stormStart', until: storm.until });
      }
    }
    storm.wasRain = rain.active;
    if (storm.active && !rain.active) {
      // The rain gave out before the storm did: the storm goes with it.
      storm.active = false;
      storm.flashUntil = 0;
      events.push({ type: 'stormEnd' });
    } else if (storm.active && s.elapsed >= storm.until) {
      storm.active = false;
      storm.flashUntil = 0;
      events.push({ type: 'stormEnd' });
    }
    // Lightning walks across a storm: a strike every few seconds.
    if (storm.active && s.elapsed >= storm.nextBolt) {
      storm.flashUntil = s.elapsed + 0.18;
      storm.nextBolt = s.elapsed + world.rng.range(3.5, 9);
      events.push({ type: 'lightning' });
    }
    // The wind eases toward its weather: gentle in the clear, hard in a storm.
    const targetWind = storm.active
      ? world.rng.range(26, 40)
      : world.rng.range(4, 10);
    storm.wind += (targetWind - storm.wind) * Math.min(1, dt * 0.5);
    // A storm soaks the wood: every fire burns down faster under it.
    if (storm.active) {
      for (const fire of s.fires) {
        fire.fuel -= STORM_FUEL_EXTRA_PER_SECOND * dt;
        if (fire.fuel <= 0) fire.fuel = 0.01;
      }
    }
    return events;
  }

  return { step, reset, fogLevel, isStorm, windSpeed, flashLevel };
}
