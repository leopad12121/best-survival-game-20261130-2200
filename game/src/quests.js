// The quest log: three small jobs at a time, each worth score when
// it is done. A finished quest is replaced by the next one in the
// deck, so there is always something to work toward while the nights
// pass. Progress is read off the game's own events — a chop, a wolf
// slain, a fish caught, a night survived — so the log can never drift
// from what the survivor actually did. Quests are a nudge, not a
// gate: the 3-day win condition does not depend on them.

import { QUEST_REPLACE_DELAY, QUEST_SLOTS } from './settings.js';

/** The deck, in order: early jobs teach the game, later ones pay more. */
const DECK = [
  { id: 'wood-10', kind: 'wood', target: 10, reward: 60, title: 'Gather 10 wood' },
  { id: 'stone-6', kind: 'stone', target: 6, reward: 60, title: 'Mine 6 stone' },
  { id: 'berry-5', kind: 'berry', target: 5, reward: 50, title: 'Pick 5 berries' },
  { id: 'campfire-1', kind: 'campfire', target: 1, reward: 120, title: 'Build a campfire' },
  { id: 'fish-2', kind: 'fish', target: 2, reward: 120, title: 'Catch 2 fish at the pond' },
  { id: 'wolf-3', kind: 'wolf', target: 3, reward: 150, title: 'Slay 3 wolves' },
  { id: 'shelter-1', kind: 'shelter', target: 1, reward: 120, title: 'Build a shelter' },
  { id: 'night-1', kind: 'night', target: 1, reward: 200, title: 'Survive a night' },
  { id: 'deer-1', kind: 'deer', target: 1, reward: 150, title: 'Hunt a deer' },
  { id: 'wood-25', kind: 'wood', target: 25, reward: 150, title: 'Gather 25 wood' },
  { id: 'fish-4', kind: 'fish', target: 4, reward: 180, title: 'Catch 4 fish at the pond' },
  { id: 'wolf-5', kind: 'wolf', target: 5, reward: 250, title: 'Slay 5 wolves' },
  { id: 'night-2', kind: 'night', target: 2, reward: 300, title: 'Survive 2 nights' },
  { id: 'berry-12', kind: 'berry', target: 12, reward: 120, title: 'Pick 12 berries' },
  { id: 'deer-2', kind: 'deer', target: 2, reward: 250, title: 'Hunt 2 deer' },
  { id: 'stone-15', kind: 'stone', target: 15, reward: 150, title: 'Mine 15 stone' },
  { id: 'wolf-8', kind: 'wolf', target: 8, reward: 400, title: 'Slay 8 wolves' },
  { id: 'night-3', kind: 'night', target: 3, reward: 500, title: 'Survive 3 nights' },
  { id: 'feed-2', kind: 'feed', target: 2, reward: 80, title: 'Feed a campfire twice' },
  { id: 'eat-3', kind: 'eat', target: 3, reward: 60, title: 'Eat 3 meals' },
  { id: 'gather-40', kind: 'gather', target: 40, reward: 200, title: 'Gather 40 things' },
  { id: 'fish-6', kind: 'fish', target: 6, reward: 250, title: 'Catch 6 fish at the pond' },
];

/** Milestones: every few finished quests pay a bonus on top. */
const MILESTONES = [
  { at: 5, reward: 200 },
  { at: 10, reward: 400 },
  { at: 15, reward: 600 },
];

export function createQuests() {
  const counts = {
    wood: 0, stone: 0, berry: 0, wolf: 0, fish: 0, deer: 0,
    campfire: 0, shelter: 0, night: 0, feed: 0, eat: 0, gather: 0,
  };
  let slots = [];
  let deckAt = 0;
  let replaceAt = 0;
  let completedTotal = 0;
  let milestoneAt = 0;

  function openSlot(def) {
    // A quest measures work done after it opens, not before: the
    // baseline is the counter's value on the day the quest is dealt.
    return {
      id: def.id, kind: def.kind, target: def.target,
      reward: def.reward, title: def.title, done: false,
      base: counts[def.kind] ?? 0,
    };
  }

  function nextFromDeck() {
    if (deckAt >= DECK.length) return null;
    const def = DECK[deckAt];
    deckAt += 1;
    return openSlot(def);
  }

  function reset() {
    for (const key of Object.keys(counts)) counts[key] = 0;
    slots = [];
    deckAt = 0;
    replaceAt = 0;
    completedTotal = 0;
    milestoneAt = 0;
    while (slots.length < QUEST_SLOTS) {
      const slot = nextFromDeck();
      if (!slot) break;
      slots.push(slot);
    }
  }

  /** How far along a quest is, from the counters this module keeps. */
  function progressOf(slot) {
    const made = (counts[slot.kind] ?? 0) - (slot.base ?? 0);
    return Math.min(slot.target, Math.max(0, made));
  }

  /** Lines for the HUD panel: a tick for finished work, a count for the rest. */
  function panelLines() {
    const lines = ['QUESTS'];
    for (const slot of slots) {
      const have = progressOf(slot);
      if (slot.done) lines.push(`DONE  ${slot.title}  (+${slot.reward})`);
      else lines.push(`${slot.title}  ${have}/${slot.target}  (+${slot.reward})`);
    }
    if (slots.length === 0) lines.push('Every quest is done — the valley is yours.');
    lines.push(`Quests done: ${completedTotal}`);
    return lines;
  }

  /** How many quests the survivor has finished in all. */
  function completedCount() {
    return completedTotal;
  }

  /** Feed the log one event; a chop, a kill and a dawn all count. */
  function noteEvent(event) {
    if (event.type === 'chop') { counts.wood += 1; counts.gather += 1; }
    else if (event.type === 'mine') { counts.stone += 1; counts.gather += 1; }
    else if (event.type === 'pick') { counts.berry += 1; counts.gather += 1; }
    else if (event.type === 'wolfDie') counts.wolf += 1;
    else if (event.type === 'deerDie') counts.deer += 1;
    else if (event.type === 'fishCaught') counts.fish += event.fish ?? 1;
    else if (event.type === 'craft' && event.kind === 'campfire') counts.campfire += 1;
    else if (event.type === 'craft' && event.kind === 'shelter') counts.shelter += 1;
    else if (event.type === 'day' || event.type === 'rest') counts.night += 1;
    else if (event.type === 'feed') counts.feed += 1;
    else if (event.type === 'eat') counts.eat += 1;
  }

  /** One fixed step: note the events, pay out finished quests, refill slots. */
  function step(s, events, dt) {
    const out = [];
    for (const event of events) noteEvent(event);
    for (const slot of slots) {
      if (!slot.done && progressOf(slot) >= slot.target) {
        slot.done = true;
        completedTotal += 1;
        s.score += slot.reward;
        out.push({ type: 'questDone', quest: slot.title, reward: slot.reward });
        // Milestones pay a bonus every few finished quests.
        const next = MILESTONES[milestoneAt];
        if (next && completedTotal >= next.at) {
          milestoneAt += 1;
          s.score += next.reward;
          out.push({ type: 'questMilestone', count: completedTotal, reward: next.reward });
        }
      }
    }
    const finished = slots.filter((slot) => slot.done);
    if (finished.length > 0) {
      if (replaceAt === 0) replaceAt = s.elapsed + QUEST_REPLACE_DELAY;
      if (s.elapsed >= replaceAt) {
        slots = slots.filter((slot) => !slot.done);
        while (slots.length < QUEST_SLOTS) {
          const slot = nextFromDeck();
          if (!slot) break;
          slots.push(slot);
        }
        replaceAt = 0;
      }
    }
    return out;
  }

  reset();
  return { step, reset, panelLines, progressOf, completedCount };
}
