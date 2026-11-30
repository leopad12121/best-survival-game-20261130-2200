// Emberfall — tuning constants. One place for every number the game
// balances on, so a tweak here is a tweak everywhere.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const WORLD_WIDTH = 2560;
export const WORLD_HEIGHT = 1920;
export const STEP = 1 / 60;
export const BEST_KEY = 'emberfall-best-days';

/** A full day lasts this long in real seconds: 66 s of daylight, 24 s of night. */
export const DAY_LENGTH = 90;
export const NIGHT_START = 66;
export const DAYS_TO_WIN = 3;

export const PLAYER_RADIUS = 14;
export const PLAYER_SPEED = 175;
export const PLAYER_REACH = 78;
export const PLAYER_ATTACK_RANGE = 84;
export const PLAYER_ATTACK_ARC = 1.15;

export const WOLF_RADIUS = 15;
export const WOLF_SPEED = 132;
export const WOLF_LUNGE_SPEED = 265;
export const WOLF_BITE_DAMAGE = 12;
export const WOLF_HEALTH = 3;
export const WOLF_AVOID_FIRE = 168;

/** Hunger drains 100 -> 0 over this many seconds; at 0, health drains. */
export const HUNGER_DRAIN_SECONDS = 260;
export const STARVING_DAMAGE_PER_SECOND = 2.2;
export const BERRY_HUNGER = 26;
export const BERRY_HEAL = 4;
export const MEAT_HUNGER = 42;
export const MEAT_HEAL = 8;

/** Resting through the night costs hunger and mends health. */
export const REST_HUNGER_COST = 30;
export const REST_HEAL = 40;
/** A lit torch burns for this many seconds. */
export const TORCH_DURATION = 45;
/** HUD bars flash a warning below these values. */
export const HP_WARNING = 30;
export const HUNGER_WARNING = 25;

export const FIRE_LIGHT_RADIUS = 185;
export const FIRE_HEAL_PER_SECOND = 2.5;
export const SHELTER_HEAL_PER_SECOND = 6;
export const TORCH_LIGHT_RADIUS = 120;

/** A campfire burns 100 fuel in ~70 s; one wood stokes +30. */
export const FIRE_FUEL_MAX = 100;
export const FIRE_FUEL_DRAIN_PER_SECOND = 1.4;
export const FIRE_FUEL_PER_WOOD = 30;
/** Below this fuel a fire warns it is burning low. */
export const FIRE_FUEL_LOW = 30;
/** Rain soaks the wood: a fire burns this much faster in a shower. */
export const RAIN_FUEL_MULTIPLIER = 1.5;

/** Wolves grow bolder as the nights pass: faster each day, to a cap. */
export const WOLF_SPEED_PER_DAY = 6;
export const WOLF_MAX_SPEED = 160;

/** What each thing costs to build. */
export const COST_CAMPFIRE = { wood: 5, stone: 3 };
export const COST_SHELTER = { wood: 8, stone: 0 };
export const COST_TORCH = { wood: 2, stone: 0 };

export const TREE_WOOD = 4;
export const ROCK_STONE = 3;
export const BUSH_BERRIES = 3;

/** Chop / mine / pick timings, in seconds of holding the action. */
export const CHOP_TIME = 0.9;
export const MINE_TIME = 1.1;
export const PICK_TIME = 0.6;
export const ATTACK_COOLDOWN = 0.42;

/** How many of each thing the world starts with. */
export const WORLD_TREES = 96;
export const WORLD_ROCKS = 42;
export const WORLD_BUSHES = 26;
export const WORLD_FLOWERS = 70;

/** Fishing at the pond: cast with G, strike again inside the bite window. */
export const FISH_CAST_RANGE = 150;
export const FISH_BITE_MIN = 2;
export const FISH_BITE_MAX = 5;
export const FISH_BITE_WINDOW = 1.2;
export const FISH_SCARE_COOLDOWN = 4;
export const FISH_SCORE = 15;
export const FISH_HUNGER = 30;
export const FISH_HEAL = 6;

/** Deer: shy grazers, good hunting — two axe hits, meat and hide. */
export const DEER_MAX = 3;
export const DEER_HEALTH = 2;
export const DEER_GRAZE_SPEED = 26;
export const DEER_FLEE_SPEED = 235;
export const DEER_FLEE_RADIUS = 150;
export const DEER_SCORE = 50;
export const DEER_MEAT = 2;
export const DEER_HIDE = 1;

/** Quests: three at a time, a new one joins when one is finished. */
export const QUEST_SLOTS = 3;
export const QUEST_REPLACE_DELAY = 2;

/** Weather: fog thickens at dawn and dusk; storms drown fires faster. */
export const FOG_DAWN_END = 6;
export const FOG_DUSK_START = 58;
export const STORM_CHANCE = 0.4;
export const STORM_MIN_SECONDS = 8;
export const STORM_MAX_SECONDS = 14;
export const STORM_FUEL_EXTRA_PER_SECOND = 1.0;

// The Alpha: boss wolf of night 3.
export const ALPHA_HEALTH = 6;
export const ALPHA_RADIUS = 24;
export const ALPHA_SPAWN_NIGHT = 3;
export const ALPHA_STALK_SPEED = 150;
export const ALPHA_LUNGE_SPEED = 320;
export const ALPHA_HOWL_SECONDS = 1.4;
export const ALPHA_LUNGE_SECONDS = 0.85;
export const ALPHA_RECOVER_SECONDS = 1.1;
export const ALPHA_BITE_DAMAGE = 12;
export const ALPHA_AVOID_FIRE = 168;
export const ALPHA_SCORE = 200;
export const ALPHA_MEAT = 4;
export const ALPHA_HIDE = 2;
export const ALPHA_HOWL_SUMMON_MAX = 2;
export const ALPHA_SUMMON_TOTAL_MAX = 4;
export const ALPHA_PACK_HEALTH = 3;
export const ALPHA_PACK_SPEED = 132;
export const ALPHA_PACK_SCORE = 100;

// Crafting upgrades (keys 4-7) and the snare's dawn catch.
export const CRAFT_AXE_COST = { wood: 6, stone: 2, hide: 0 };
export const CRAFT_KNIFE_COST = { wood: 2, stone: 4, hide: 1 };
export const CRAFT_LANTERN_COST = { wood: 3, stone: 2, hide: 1 };
export const CRAFT_SNARE_COST = { wood: 4, stone: 0, hide: 2 };
export const LANTERN_LIGHT_BONUS = 70;
export const SNARE_CATCH_CHANCE = 0.6;

// Run statistics: best score across runs in this session.
export const STATS_BEST_SCORE_KEY = 'emberfall-best-score';
