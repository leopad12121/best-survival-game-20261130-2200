// Run statistics: what this run actually did, shown on the
// win / lose screen and kept as the session best.
//
// The counters are read off the game's own events, the same stream
// the announcements and the quest log read: a wolf only counts as
// slain when a 'wolfDie' (or 'alphaDie') event fires, a deer only
// when a 'deerDie' fires, a fish only when a 'fishCaught' fires.
// Quest completions are handed in as a count, because the quest
// step runs after this one. Days survived and the final score come
// from the world state at the end of the run. The best score is
// kept in memory for the session and, when a browser is present,
// in localStorage — guarded, so the headless sim (no window at
// all) runs the same code without tripping.

import { STATS_BEST_SCORE_KEY } from './settings.js';

function loadBest() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    return Number.parseInt(window.localStorage.getItem(STATS_BEST_SCORE_KEY) ?? '0', 10) || 0;
  } catch (err) {
    return 0;
  }
}

function saveBest(value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STATS_BEST_SCORE_KEY, String(value));
  } catch (err) {
    // No storage (headless sim, private mode): the in-memory best
    // still stands for the rest of the session.
  }
}

export function createStats() {
  let wolves = 0;
  let deer = 0;
  let fish = 0;
  let quests = 0;
  let alpha = 0;
  let best = loadBest();

  function reset() {
    wolves = 0;
    deer = 0;
    fish = 0;
    quests = 0;
    alpha = 0;
  }

  function step(s, events, dt, questsDone) {
    for (const ev of events) {
      if (ev.type === 'wolfDie') wolves += 1;
      else if (ev.type === 'deerDie') deer += 1;
      else if (ev.type === 'fishCaught') fish += 1;
      else if (ev.type === 'alphaDie') {
        wolves += 1;
        alpha += 1;
      }
    }
    if (typeof questsDone === 'number' && questsDone > quests) quests = questsDone;
    return [];
  }

  function finish(score) {
    if (score > best) {
      best = score;
      saveBest(best);
    }
    return best;
  }

  function summary() {
    return { deer, fish, quests, wolves, alpha, bestScore: best };
  }

  return { step, reset, finish, summary };
}
