// Boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the painter draws what is
// there. The game moves between five screens: title, play, paused,
// game over and win.
//
// ?seed=N fixes the valley. ?shot=day|night|gather|threat (with
// &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, DAYS_TO_WIN, STEP } from './settings.js';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createCreatures } from './creatures.js';
import { createDeer } from './deer.js';
import { createFishing } from './fishing.js';
import { createQuests } from './quests.js';
import { createWeather } from './weather.js';
import { createAlpha } from './alpha.js';
import { createCrafting } from './crafting.js';
import { createStats } from './stats.js';
import { createControls } from './controls.js';
import {
  createPainter, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
} from './paint.js';
import { stageShot } from './staging.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const player = createPlayer();
const creatures = createCreatures(world);
const deer = createDeer(world);
const fishing = createFishing(world);
const quests = createQuests();
const weather = createWeather(world);
const alpha = createAlpha(world);
const crafting = createCrafting(world);
const stats = createStats();
const painter = createPainter(canvas, world);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit.
  }
}

// Tiny synth: every sound is an oscillator the code makes, no files.
let audio = null;
let muted = false;
function ensureAudio() {
  if (audio) return;
  try {
    audio = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    audio = null;
  }
}
function tone(freq, dur, type, vol, slideTo) {
  if (!audio || muted) return;
  try {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audio.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, audio.currentTime + dur);
    gain.gain.setValueAtTime(vol, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + dur);
  } catch {
    // Sound is garnish: a failure never stops the game.
  }
}
function soundFor(event) {
  if (event.type === 'chop') tone(140, 0.09, 'triangle', 0.25, 90);
  else if (event.type === 'mine') tone(220, 0.08, 'square', 0.12, 140);
  else if (event.type === 'pick') tone(660, 0.12, 'sine', 0.2, 880);
  else if (event.type === 'craft') { tone(392, 0.1, 'triangle', 0.2); setTimeout(() => tone(523, 0.14, 'triangle', 0.2), 90); }
  else if (event.type === 'feed') tone(330, 0.12, 'triangle', 0.2, 440);
  else if (event.type === 'fireOut') tone(160, 0.5, 'sine', 0.2, 90);
  else if (event.type === 'eat') tone(520, 0.1, 'sine', 0.2, 700);
  else if (event.type === 'hit') tone(300, 0.08, 'square', 0.15, 180);
  else if (event.type === 'wolfDie') { tone(220, 0.2, 'sawtooth', 0.15, 60); }
  else if (event.type === 'fishCaught') tone(700, 0.15, 'sine', 0.2, 300);
  else if (event.type === 'fishBite') tone(880, 0.08, 'sine', 0.18);
  else if (event.type === 'deerDie') tone(180, 0.25, 'sawtooth', 0.15, 50);
  else if (event.type === 'questDone') { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.15, 'triangle', 0.18), i * 110)); }
  else if (event.type === 'questMilestone') { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.2), i * 120)); }
  else if (event.type === 'stormStart') tone(90, 0.8, 'sawtooth', 0.18, 55);
  else if (event.type === 'lightning') tone(1200, 0.12, 'square', 0.08, 300);
  else if (event.type === 'bite') tone(110, 0.3, 'sawtooth', 0.3, 55);
  else if (event.type === 'howl') tone(420, 0.9, 'sine', 0.12, 180);
  else if (event.type === 'alphaHowl') { tone(180, 1.1, 'sawtooth', 0.2, 90); setTimeout(() => tone(420, 0.7, 'sine', 0.12, 180), 350); }
  else if (event.type === 'alphaDie') { [196, 262, 392, 523].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.2), i * 130)); }
  else if (event.type === 'snareCatch') tone(660, 0.15, 'triangle', 0.2, 880);
  else if (event.type === 'night') tone(196, 0.5, 'sine', 0.15, 130);
  else if (event.type === 'rest') { tone(392, 0.2, 'sine', 0.15); setTimeout(() => tone(523, 0.25, 'sine', 0.15), 160); }
  else if (event.type === 'win') { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.2), i * 140)); }
  else if (event.type === 'over') { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.2), i * 160)); }
}

function runShot(name) {
  const view = stageShot(name, world, player, creatures, readBest);
  view.world = world;
  let painted = 0;
  function paint() {
    painter.draw(view);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const view = {
    world,
    screen: SCREEN_TITLE,
    bestDays: readBest(),
    stats: null,
    camera: { x: 0, y: 0 },
    craftButtons: [],
    quests,
    weather,
    fishing,
    alpha,
    crafting,
    stats,
  };
  const controls = createControls(canvas, () => view);
  let accumulator = 0;
  let last = performance.now();
  // Hiding the tab pauses the game: the wolves never eat a survivor
  // who stepped away from the keyboard.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && view.screen === SCREEN_PLAY) {
      view.screen = SCREEN_PAUSED;
      announce('Paused — the tab was hidden.');
    }
  });

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    ensureAudio();
    world.reset(seed);
    player.reset();
    deer.reset();
    fishing.reset();
    quests.reset();
    weather.reset();
    alpha.reset();
    crafting.reset();
    stats.reset();
    view.screen = SCREEN_PLAY;
    view.stats = null;
    announce('Day 1. Gather wood and stone, build a campfire before nightfall.');
  }

  function endGame(won) {
    const s = world.state;
    const days = won ? DAYS_TO_WIN : Math.max(0, s.day - 1);
    const score = s.score + days * 500;
    s.score = score;
    stats.finish(score);
    // A new best is beaten, not matched: the old best is read before
    // it is replaced, so tying it no longer claims a record.
    const newBest = days > view.bestDays;
    const best = Math.max(view.bestDays, days);
    view.bestDays = best;
    saveBest(best);
    view.stats = { days, score, kills: s.kills, gathered: s.gathered, best, newBest, ...stats.summary() };
    view.screen = won ? SCREEN_WIN : SCREEN_OVER;
    announce(won
      ? `You survived ${DAYS_TO_WIN} days! Score ${score}.`
      : `The wild claims you on day ${s.day}. Score ${score}. Best ${best} days.`);
  }

  function applyEvents(events) {
    for (const event of events) {
      soundFor(event);
      if (event.type === 'day') {
        const s = world.state;
        s.score += 500;
        announce(`Day ${event.day} dawns. +500 for surviving the night.`);
      } else if (event.type === 'night') {
        announce(`Night ${event.day}. The wolves are hunting — stay in the firelight.`);
      } else if (event.type === 'howl') {
        announce('A wolf howls nearby.');
      } else if (event.type === 'bite') {
        announce(`A wolf bites you! Health ${Math.ceil(world.state.player.hp)}.`);
      } else if (event.type === 'wolfDie') {
        announce('Wolf slain — meat and hide in your pack.');
      } else if (event.type === 'alphaHowl') {
        announce('A huge grey shape slips from the treeline — the Alpha is hunting. Its howl answers from the dark.');
      } else if (event.type === 'alphaDie') {
        announce('The Alpha falls! Four meat, two hide, and +200 score.');
      } else if (event.type === 'snareCatch') {
        announce('Your snare caught a deer overnight — meat and hide in your pack.');
      } else if (event.type === 'fishCaught') {
        announce('Caught a fish! Press E to eat it when hungry.');
      } else if (event.type === 'deerDie') {
        announce('Deer hunted — meat and hide in your pack.');
      } else if (event.type === 'questDone') {
        announce(`Quest complete: ${event.quest} — +${event.reward} score.`);
      } else if (event.type === 'questMilestone') {
        announce(`${event.count} quests done — milestone bonus +${event.reward} score!`);
      } else if (event.type === 'stormStart') {
        announce('A storm rolls in — fires burn faster, and the fog thickens.');
      } else if (event.type === 'stormEnd') {
        announce('The storm passes.');
      } else if (event.type === 'rest') {
        announce(`You slept through the night. Day ${event.day} dawns, and you wake hungry.`);
      } else if (event.type === 'craft') {
        announce(event.kind === 'campfire' ? 'Campfire built. Its light keeps the wolves back.' : `${event.kind} built.`);
      } else if (event.type === 'fireOut') {
        announce('Your campfire has died. Build or feed a new one before dark.');
      } else if (event.type === 'over' || event.type === 'win') {
        endGame(event.type === 'win');
        return;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const s = world.state;
    const input = controls.read(view);

    if (view.screen === SCREEN_TITLE || view.screen === SCREEN_OVER || view.screen === SCREEN_WIN) {
      if (input.confirm) startGame();
      // The title screen shows the valley at dawn, slowly breathing.
      s.elapsed += elapsed;
      s.time = 8 + Math.sin(s.elapsed * 0.05) * 0.5;
    } else if (view.screen === SCREEN_PAUSED) {
      if (input.pause || input.confirm) {
        view.screen = SCREEN_PLAY;
        announce('Back to it.');
      }
    } else if (view.screen === SCREEN_PLAY) {
      if (input.pause) {
        view.screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (input.mute) {
        muted = !muted;
        announce(muted ? 'Sound off.' : 'Sound on.');
      } else {
        accumulator += elapsed;
        while (accumulator >= STEP) {
          accumulator -= STEP;
          const events = [];
          events.push(...fishing.step(s, input, STEP));
          events.push(...player.step(s, world, input, STEP));
          events.push(...creatures.step(s, STEP));
          events.push(...deer.step(s, STEP));
          events.push(...weather.step(s, STEP));
          events.push(...alpha.step(s, STEP));
          events.push(...crafting.step(s, input, events, STEP));
          events.push(...stats.step(s, events, STEP, quests.completedCount()));
          events.push(...world.step(STEP));
          // Quests read the whole step's events, so they run last.
          events.push(...quests.step(s, events, STEP));
          s.objective = world.objectiveFor(s);
          applyEvents(events);
          if (view.screen !== SCREEN_PLAY) break;
        }
      }
    }

    painter.draw(view);
  }

  announce('Emberfall. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot === 'day' || shot === 'night' || shot === 'gather' || shot === 'threat') {
  runShot(shot);
} else {
  runGame();
}
