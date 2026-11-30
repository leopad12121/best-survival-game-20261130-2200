// The painter: everything the eye sees. Terrain from the world's
// offscreen canvas, entities sorted by depth, then the day/night
// light (a darkness layer with holes cut for firelight), weather,
// and a HUD drawn in the same hand-painted style as the world.
// Screens: title, play, paused, game over, win.

import {
  COST_CAMPFIRE, COST_SHELTER, COST_TORCH, FIRE_FUEL_LOW, FIRE_LIGHT_RADIUS,
  HP_WARNING, HUNGER_WARNING, TORCH_LIGHT_RADIUS, VIEW_HEIGHT, VIEW_WIDTH, WORLD_HEIGHT, WORLD_WIDTH, LANTERN_LIGHT_BONUS,
} from './settings.js';
import { isNight, lightLevel } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const INV_SLOTS = [
  { key: 'wood', label: 'Wood', color: '#c98f4a' },
  { key: 'stone', label: 'Stone', color: '#b8b8b8' },
  { key: 'berry', label: 'Berry', color: '#ff5d7e' },
  { key: 'meat', label: 'Meat', color: '#e08a4a' },
  { key: 'hide', label: 'Hide', color: '#d8c08a' },
  { key: 'fish', label: 'Fish', color: '#7ab8e8' },
];

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function drawBar(g, x, y, w, h, frac, fill, label, text) {
  g.fillStyle = 'rgba(10, 14, 10, 0.72)';
  roundRect(g, x - 2, y - 2, w + 4, h + 4, 6);
  g.fill();
  g.fillStyle = '#2a2f26';
  roundRect(g, x, y, w, h, 5);
  g.fill();
  g.fillStyle = fill;
  if (frac > 0) {
    roundRect(g, x, y, Math.max(6, w * frac), h, 5);
    g.fill();
  }
  g.fillStyle = '#ffffff';
  g.font = '700 13px system-ui, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(label, x + 8, y + h / 2 + 0.5);
  g.textAlign = 'right';
  g.fillText(text, x + w - 8, y + h / 2 + 0.5);
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawIcon(g, kind, x, y, size) {
  g.save();
  g.translate(x, y);
  if (kind === 'wood') {
    g.fillStyle = '#8a5a28';
    g.fillRect(-size / 2, -size / 4, size, size / 2);
    g.fillStyle = '#c98f4a';
    g.beginPath();
    g.arc(size / 2, 0, size / 4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#7a4a1e';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(size / 2, 0, size / 6, 0, Math.PI * 2);
    g.stroke();
  } else if (kind === 'stone') {
    g.fillStyle = '#9a9a9a';
    g.beginPath();
    g.moveTo(-size / 2, size / 4);
    g.lineTo(-size / 4, -size / 3);
    g.lineTo(size / 4, -size / 2);
    g.lineTo(size / 2, size / 6);
    g.lineTo(size / 6, size / 2);
    g.closePath();
    g.fill();
    g.fillStyle = '#c8c8c8';
    g.beginPath();
    g.moveTo(-size / 4, -size / 3);
    g.lineTo(size / 4, -size / 2);
    g.lineTo(size / 6, 0);
    g.lineTo(-size / 6, 0);
    g.closePath();
    g.fill();
  } else if (kind === 'berry') {
    g.fillStyle = '#ff5d7e';
    for (const [dx, dy] of [[-5, 2], [5, 2], [0, -5]]) {
      g.beginPath();
      g.arc(dx, dy, size / 4.5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#7ac74f';
    g.fillRect(-1, -size / 2 - 2, 2, 6);
  } else if (kind === 'meat') {
    g.fillStyle = '#b45a3a';
    g.beginPath();
    g.ellipse(0, 0, size / 2.2, size / 3, 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e8d8c8';
    g.fillRect(size / 2.4, -2, size / 3, 4);
  } else if (kind === 'hide') {
    g.fillStyle = '#d8c08a';
    g.beginPath();
    g.moveTo(-size / 2, -size / 3);
    g.quadraticCurveTo(0, -size / 2, size / 2, -size / 4);
    g.quadraticCurveTo(size / 3, size / 3, 0, size / 2);
    g.quadraticCurveTo(-size / 3, size / 3, -size / 2, -size / 3);
    g.closePath();
    g.fill();
    g.strokeStyle = '#a8884a';
    g.lineWidth = 1.5;
    g.stroke();
  } else if (kind === 'fish') {
    g.fillStyle = '#7ab8e8';
    g.beginPath();
    g.ellipse(0, 0, size / 2.2, size / 3.4, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(-size / 2.2, 0);
    g.lineTo(-size / 2.2 - 7, -size / 4);
    g.lineTo(-size / 2.2 - 7, size / 4);
    g.closePath();
    g.fill();
    g.fillStyle = '#1c2a3a';
    g.beginPath();
    g.arc(size / 4, -1, 2, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function drawTree(g, tree, time) {
  const sway = Math.sin(time * 0.9 + tree.sway) * 2.5;
  g.save();
  g.translate(tree.x, tree.y);
  g.fillStyle = '#6b4423';
  g.fillRect(-5, -6, 10, 22);
  g.fillStyle = '#2f5c22';
  g.beginPath();
  g.arc(sway * 0.4, -26, 26 * tree.size, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3a7029';
  g.beginPath();
  g.arc(-10 + sway * 0.4, -16, 17 * tree.size, 0, Math.PI * 2);
  g.arc(12 + sway * 0.4, -18, 16 * tree.size, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#4c8a35';
  g.beginPath();
  g.arc(sway * 0.5, -34, 13 * tree.size, 0, Math.PI * 2);
  g.fill();
  if (tree.hp < 3) {
    // Chop marks: the tree shows its wounds.
    g.strokeStyle = '#e8d8a8';
    g.lineWidth = 2;
    for (let i = 0; i < 3 - tree.hp; i += 1) {
      g.beginPath();
      g.moveTo(-8 + i * 5, 4 + i * 3);
      g.lineTo(-2 + i * 5, 10 + i * 3);
      g.stroke();
    }
  }
  g.restore();
}

function drawRock(g, rock) {
  g.save();
  g.translate(rock.x, rock.y);
  g.scale(rock.size, rock.size);
  g.fillStyle = '#8d8d8d';
  g.beginPath();
  g.moveTo(-18, 10);
  g.lineTo(-12, -12);
  g.lineTo(4, -18);
  g.lineTo(18, -4);
  g.lineTo(14, 12);
  g.closePath();
  g.fill();
  g.fillStyle = '#b5b5b5';
  g.beginPath();
  g.moveTo(-12, -12);
  g.lineTo(4, -18);
  g.lineTo(10, -6);
  g.lineTo(-4, 0);
  g.closePath();
  g.fill();
  if (rock.hp < 3) {
    g.strokeStyle = '#e8e8e8';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-4, -8);
    g.lineTo(6, 4);
    g.moveTo(6, -8);
    g.lineTo(-2, 4);
    g.stroke();
  }
  g.restore();
}

function drawBush(g, bush, time) {
  g.save();
  g.translate(bush.x, bush.y);
  g.fillStyle = '#2e6b24';
  g.beginPath();
  g.arc(0, -6, 20, 0, Math.PI * 2);
  g.arc(-14, 0, 14, 0, Math.PI * 2);
  g.arc(14, 0, 14, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3f8a30';
  g.beginPath();
  g.arc(-6, -12, 10, 0, Math.PI * 2);
  g.arc(8, -10, 9, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < bush.berries; i += 1) {
    const a = (i / 3) * Math.PI * 2 + time * 0.1;
    g.fillStyle = '#ff5d7e';
    g.beginPath();
    g.arc(Math.cos(a) * 12, -8 + Math.sin(a) * 7, 4.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath();
    g.arc(Math.cos(a) * 12 - 1.5, -9.5 + Math.sin(a) * 7, 1.5, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function drawFlame(g, x, y, size, time, seed) {
  const flick = Math.sin(time * 11 + seed) * 0.14 + Math.sin(time * 23 + seed * 2) * 0.08;
  const h = size * (1 + flick);
  g.save();
  g.translate(x, y);
  g.fillStyle = '#e86a1a';
  g.beginPath();
  g.moveTo(-size * 0.55, 0);
  g.quadraticCurveTo(-size * 0.7, -h * 0.7, 0, -h);
  g.quadraticCurveTo(size * 0.7, -h * 0.7, size * 0.55, 0);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffb347';
  g.beginPath();
  g.moveTo(-size * 0.32, 0);
  g.quadraticCurveTo(-size * 0.4, -h * 0.45, 0, -h * 0.62);
  g.quadraticCurveTo(size * 0.4, -h * 0.45, size * 0.32, 0);
  g.closePath();
  g.fill();
  g.fillStyle = '#fff3c8';
  g.beginPath();
  g.ellipse(0, -h * 0.22, size * 0.16, h * 0.2, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawFire(g, fire, time) {
  g.save();
  g.translate(fire.x, fire.y);
  g.fillStyle = '#7d7d7d';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * 20, Math.sin(a) * 8 + 4, 6, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#6b4423';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-12, 6);
  g.lineTo(12, -4);
  g.moveTo(12, 6);
  g.lineTo(-12, -4);
  g.stroke();
  drawFlame(g, 0, 2, 20, time, fire.born);
  // Fuel bar: the fire burns down unless it is fed wood.
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.fillRect(-18, -38, 36, 5);
  g.fillStyle = fire.fuel > 30 ? '#ffb347' : '#ff5d3a';
  g.fillRect(-17, -37, 34 * Math.max(0, fire.fuel / 100), 3);
  g.restore();
}

function drawShelter(g, shelter) {
  g.save();
  g.translate(shelter.x, shelter.y);
  g.fillStyle = '#8a6a3a';
  g.beginPath();
  g.moveTo(-34, 10);
  g.lineTo(0, -34);
  g.lineTo(34, 10);
  g.closePath();
  g.fill();
  g.fillStyle = '#a8844a';
  g.beginPath();
  g.moveTo(-24, 10);
  g.lineTo(0, -24);
  g.lineTo(24, 10);
  g.closePath();
  g.fill();
  g.fillStyle = '#2a2018';
  g.beginPath();
  g.moveTo(-12, 10);
  g.lineTo(0, -10);
  g.lineTo(12, 10);
  g.closePath();
  g.fill();
  g.strokeStyle = '#5d4120';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-34, 10);
  g.lineTo(0, -34);
  g.lineTo(34, 10);
  g.stroke();
  g.restore();
}

function drawWolf(g, wolf, time, night) {
  const running = wolf.state === 'lunge';
  const bob = running ? Math.sin(time * 18) * 3 : Math.sin(time * 2 + wolf.x) * 1.2;
  g.save();
  g.translate(wolf.x, wolf.y + bob * 0.4);
  const facing = wolf.dirX >= 0 ? 1 : -1;
  g.scale(facing * 1.2, 1.2);
  if (wolf.flash > 0) {
    g.globalAlpha = 0.55 + wolf.flash;
  }
  g.fillStyle = '#5a5a60';
  // Tail, body, head, ears — one grey shape the eye reads at once.
  g.beginPath();
  g.moveTo(-16, -2);
  g.quadraticCurveTo(-30, -8, -26, 4);
  g.quadraticCurveTo(-20, 2, -14, 2);
  g.closePath();
  g.fill();
  g.fillStyle = '#6e6e76';
  g.beginPath();
  g.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7d7d86';
  g.beginPath();
  g.arc(16, -8, 11, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#5a5a60';
  g.beginPath();
  g.moveTo(10, -16);
  g.lineTo(13, -26);
  g.lineTo(17, -16);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(18, -17);
  g.lineTo(22, -26);
  g.lineTo(25, -16);
  g.closePath();
  g.fill();
  // Snout and teeth when lunging.
  g.fillStyle = '#565660';
  g.beginPath();
  g.ellipse(26, -5, 7, 5, 0, 0, Math.PI * 2);
  g.fill();
  if (running) {
    g.fillStyle = '#ffffff';
    g.fillRect(28, -4, 3, 4);
  }
  // Legs, mid-stride when lunging.
  g.strokeStyle = '#5a5a60';
  g.lineWidth = 4;
  const legSwing = running ? 8 : 2;
  for (const [lx, phase] of [[-12, 0], [-4, 1], [6, 1], [13, 0]]) {
    g.beginPath();
    g.moveTo(lx, 6);
    g.lineTo(lx + (phase ? legSwing : -legSwing), 13);
    g.stroke();
  }
  // Eyes: amber by day, burning red after dark.
  g.fillStyle = night ? '#ff3b30' : '#ffb347';
  g.beginPath();
  g.arc(18, -10, 2.4, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Health pips over a wounded wolf.
  if (wolf.hp < 3) {
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(wolf.x - 16, wolf.y - 34, 32, 5);
    g.fillStyle = '#ff5d5d';
    g.fillRect(wolf.x - 15, wolf.y - 33, 30 * (wolf.hp / 3), 3);
  }
}

function drawAlpha(g, a, time) {
  // The Alpha: a wolf half again as big, pale grey with a dark saddle,
  // red eyes, and a head that lifts to the sky while it howls.
  const howling = a.state === 'howl';
  const lunging = a.state === 'lunge';
  const flash = a.hurt > 0 ? 0.5 : 0;
  g.save();
  g.translate(a.x, a.y);
  g.rotate(a.angle);
  if (lunging) g.scale(1.15, 0.9);
  // Tail, low and bristling.
  g.strokeStyle = '#5d5a55';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(-22, 0);
  g.lineTo(-36, -8 + Math.sin(time * 3) * 2);
  g.stroke();
  // Body: pale grey barrel, dark saddle along the back.
  g.fillStyle = flash ? '#e8e0d0' : '#9a968e';
  g.beginPath();
  g.ellipse(0, 0, 26, 14, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = flash ? '#d8d0c0' : '#6e6a63';
  g.beginPath();
  g.ellipse(-2, -7, 20, 7, 0, 0, Math.PI * 2);
  g.fill();
  // Head: raised high while howling, level while stalking.
  const hx = 26;
  const hy = howling ? -14 : -2;
  g.fillStyle = flash ? '#e8e0d0' : '#8d8880';
  g.beginPath();
  g.arc(hx, hy, 10, 0, Math.PI * 2);
  g.fill();
  // Ears.
  g.beginPath();
  g.moveTo(hx - 6, hy - 7);
  g.lineTo(hx - 3, hy - 15);
  g.lineTo(hx + 1, hy - 8);
  g.fill();
  g.beginPath();
  g.moveTo(hx + 3, hy - 8);
  g.lineTo(hx + 7, hy - 15);
  g.lineTo(hx + 9, hy - 6);
  g.fill();
  // Snout and open jaw while howling.
  g.fillStyle = '#6e6a63';
  g.beginPath();
  g.ellipse(hx + 9, hy + (howling ? -2 : 3), 7, 4, 0, 0, Math.PI * 2);
  g.fill();
  if (howling) {
    g.fillStyle = '#3a3230';
    g.beginPath();
    g.ellipse(hx + 10, hy + 3, 4, 3, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Red eyes — the only colour on the beast.
  g.fillStyle = '#ff2e1f';
  g.beginPath();
  g.arc(hx + 2, hy - 3, 2.2, 0, Math.PI * 2);
  g.arc(hx + 7, hy - 3, 2.2, 0, Math.PI * 2);
  g.fill();
  // Legs, mid-stride.
  g.strokeStyle = flash ? '#e8e0d0' : '#8d8880';
  g.lineWidth = 5;
  const stride = Math.sin(time * 9) * 5;
  g.beginPath();
  g.moveTo(-12, 10);
  g.lineTo(-12 + stride, 20);
  g.moveTo(12, 10);
  g.lineTo(12 - stride, 20);
  g.stroke();
  // Wound pips: one red tick per hit taken.
  g.fillStyle = '#ff2e1f';
  for (let i = 0; i < 6 - a.hp; i++) {
    g.fillRect(-18 + i * 7, -24, 4, 4);
  }
  g.restore();
}

function drawDeer(g, deer, time) {
  const running = deer.state === 'flee';
  const bob = running ? Math.sin(time * 16) * 3 : Math.sin(deer.headDown) * 1.5;
  // Grazing lowers the head; alarmed deer hold it high and still.
  const headDrop = deer.state === 'graze' ? 7 + Math.sin(deer.headDown) * 3 : 0;
  g.save();
  g.translate(deer.x, deer.y + bob * 0.4);
  const facing = deer.dirX >= 0 ? 1 : -1;
  g.scale(facing * deer.size, deer.size);
  if (deer.flash > 0) {
    g.globalAlpha = 0.55 + deer.flash;
  }
  // White tail flag, raised while fleeing.
  g.fillStyle = '#f2ead8';
  g.beginPath();
  g.moveTo(-19, -6);
  g.quadraticCurveTo(-30, -14 - (running ? 6 : 0), -27, -2);
  g.quadraticCurveTo(-22, -2, -18, -1);
  g.closePath();
  g.fill();
  // Tawny body, paler belly.
  g.fillStyle = '#a8763e';
  g.beginPath();
  g.ellipse(0, -2, 21, 12, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#d8b078';
  g.beginPath();
  g.ellipse(0, 4, 16, 6, 0, 0, Math.PI * 2);
  g.fill();
  // Long legs, mid-stride when running.
  g.strokeStyle = '#8a5f30';
  g.lineWidth = 3.5;
  const legSwing = running ? 9 : 2;
  for (const [lx, phase] of [[-13, 0], [-5, 1], [6, 1], [14, 0]]) {
    g.beginPath();
    g.moveTo(lx, 6);
    g.lineTo(lx + (phase ? legSwing : -legSwing), 14);
    g.stroke();
  }
  // Neck and head, lowered to the grass while grazing.
  g.strokeStyle = '#a8763e';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(16, -8);
  g.lineTo(24, -20 + headDrop);
  g.stroke();
  g.fillStyle = '#a8763e';
  g.beginPath();
  g.arc(25, -22 + headDrop, 7.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#8a5f30';
  g.beginPath();
  g.ellipse(31, -20 + headDrop, 5, 3.5, 0.3, 0, Math.PI * 2);
  g.fill();
  // Antlers on a grown deer, small nubs on a young one.
  g.strokeStyle = '#6b4a22';
  g.lineWidth = 2.5;
  const tine = deer.size > 1.02 ? 7 : 3;
  for (const bx of [22, 27]) {
    g.beginPath();
    g.moveTo(bx, -28 + headDrop);
    g.lineTo(bx - 2, -36 - tine + headDrop);
    g.moveTo(bx, -28 + headDrop);
    g.lineTo(bx + 3, -35 - tine + headDrop);
    g.stroke();
  }
  // Ears and a dark, watchful eye.
  g.fillStyle = '#a8763e';
  g.beginPath();
  g.moveTo(19, -27 + headDrop);
  g.lineTo(17, -33 + headDrop);
  g.lineTo(22, -29 + headDrop);
  g.closePath();
  g.fill();
  g.fillStyle = '#1c1410';
  g.beginPath();
  g.arc(27, -23 + headDrop, 1.8, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Health pips over a wounded deer.
  if (deer.hp < 2) {
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(deer.x - 14, deer.y - 40, 28, 5);
    g.fillStyle = '#ff5d5d';
    g.fillRect(deer.x - 13, deer.y - 39, 26 * (deer.hp / 2), 3);
  }
}

function drawPlayer(g, p, time) {
  const bob = p.moving ? Math.sin(time * 11) * 2.5 : Math.sin(time * 2) * 1;
  g.save();
  g.translate(p.x, p.y + bob * 0.3);
  g.scale(1.3, 1.3);
  if (p.hurt > 0) g.globalAlpha = 0.6 + 0.4 * Math.sin(time * 30);
  // A pale ring at the survivor's feet, so the eye finds them at once.
  g.fillStyle = 'rgba(255, 250, 220, 0.35)';
  g.beginPath();
  g.ellipse(0, 14, 17, 6, 0, 0, Math.PI * 2);
  g.fill();
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath();
  g.ellipse(0, 14, 14, 5, 0, 0, Math.PI * 2);
  g.fill();
  // Legs.
  g.strokeStyle = '#3a2e22';
  g.lineWidth = 5;
  const step = p.moving ? Math.sin(time * 11) * 6 : 0;
  g.beginPath();
  g.moveTo(-4, 2);
  g.lineTo(-4 + step, 13);
  g.moveTo(4, 2);
  g.lineTo(4 - step, 13);
  g.stroke();
  // Green hooded cloak, bright enough to read against the grass.
  g.fillStyle = '#4c8540';
  g.beginPath();
  g.moveTo(-11, 12);
  g.quadraticCurveTo(-13, -6, -7, -10);
  g.lineTo(7, -10);
  g.quadraticCurveTo(13, -6, 11, 12);
  g.closePath();
  g.fill();
  g.fillStyle = '#66a854';
  g.beginPath();
  g.arc(0, -11, 9, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#e8c898';
  g.beginPath();
  g.arc(p.dirX * 3, -10 + p.dirY * 2, 5.5, 0, Math.PI * 2);
  g.fill();
  // Backpack.
  g.fillStyle = '#7a5a28';
  g.fillRect(-p.dirX * 8 - 6, -6, 7, 11);
  // The axe, raised mid-swing.
  const swing = p.swing > 0 ? Math.sin(p.swing * Math.PI) : 0;
  const armAngle = p.swingAngle + (p.swing > 0 ? -0.9 + swing * 1.6 : 0);
  const hx = Math.cos(armAngle) * 20;
  const hy = Math.sin(armAngle) * 20 - 4;
  g.strokeStyle = '#6b4423';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(p.dirX * 8, -2);
  g.lineTo(hx, hy);
  g.stroke();
  g.fillStyle = '#c8c8c8';
  g.beginPath();
  g.arc(hx, hy, 6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#9a9a9a';
  g.beginPath();
  g.arc(hx + 2, hy - 2, 3, 0, Math.PI * 2);
  g.fill();
  // Swing arc, bright while the axe moves.
  if (p.swing > 0.25) {
    g.strokeStyle = `rgba(255, 240, 180, ${0.7 * p.swing})`;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, -2, 34, p.swingAngle - 1.1, p.swingAngle + 1.1);
    g.stroke();
  }
  g.restore();
}

export function createPainter(canvas, world) {
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const g = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW_WIDTH;
  lightCanvas.height = VIEW_HEIGHT;
  const lg = lightCanvas.getContext('2d');

  function cameraFor(s) {
    const p = s.player;
    let x = clamp(p.x - VIEW_WIDTH / 2, 0, WORLD_WIDTH - VIEW_WIDTH);
    let y = clamp(p.y - VIEW_HEIGHT / 2, 0, WORLD_HEIGHT - VIEW_HEIGHT);
    if (s.shake > 0) {
      // Deterministic wobble, so a staged screenshot replays exactly.
      x += Math.sin(s.elapsed * 47) * s.shake * 7;
      y += Math.cos(s.elapsed * 53) * s.shake * 7;
    }
    return { x, y };
  }

  function drawWorld(s, camera, view) {
    g.drawImage(world.terrain, -camera.x, -camera.y);
    // Drifting cloud shadows.
    g.fillStyle = 'rgba(20, 30, 20, 0.10)';
    for (const cloud of s.clouds) {
      g.beginPath();
      g.ellipse(cloud.x - camera.x, cloud.y - camera.y, cloud.rx, cloud.ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    // Entities, deepest first.
    const drawables = [];
    for (const t of s.trees) drawables.push({ y: t.y, fn: () => drawTree(g, t, s.elapsed) });
    for (const r of s.rocks) drawables.push({ y: r.y, fn: () => drawRock(g, r) });
    for (const b of s.bushes) drawables.push({ y: b.y, fn: () => drawBush(g, b, s.elapsed) });
    for (const f of s.fires) drawables.push({ y: f.y, fn: () => drawFire(g, f, s.elapsed) });
    for (const sh of s.shelters) drawables.push({ y: sh.y, fn: () => drawShelter(g, sh) });
    for (const w of s.wolves) drawables.push({ y: w.y, fn: () => drawWolf(g, w, s.elapsed, isNight(s.time)) });
    for (const d of s.deer) drawables.push({ y: d.y, fn: () => drawDeer(g, d, s.elapsed) });
    if (view && view.alpha) {
      const boss = view.alpha.alpha();
      if (boss) drawables.push({ y: boss.y, fn: () => drawAlpha(g, boss, s.elapsed) });
      for (const w of view.alpha.pack()) {
        drawables.push({ y: w.y, fn: () => drawWolf(g, w, s.elapsed, isNight(s.time)) });
      }
    }
    if (view && view.crafting) {
      const spot = view.crafting.snareSpot();
      if (spot) {
        drawables.push({
          y: spot.y,
          fn: () => {
            g.strokeStyle = '#d8c08a';
            g.lineWidth = 2;
            g.beginPath();
            g.arc(spot.x, spot.y, 11, 0, Math.PI * 2);
            g.moveTo(spot.x - 8, spot.y - 8);
            g.lineTo(spot.x + 8, spot.y + 8);
            g.moveTo(spot.x + 8, spot.y - 8);
            g.lineTo(spot.x - 8, spot.y + 8);
            g.stroke();
          },
        });
      }
    }
    drawables.push({ y: s.player.y, fn: () => drawPlayer(g, s.player, s.elapsed) });
    drawables.sort((a, b) => a.y - b.y);
    g.save();
    g.translate(-camera.x, -camera.y);
    for (const d of drawables) d.fn();
    // Gather particles and floating popups.
    for (const p of s.particles) {
      g.globalAlpha = Math.max(0, p.life / p.maxLife);
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.font = '700 15px system-ui, sans-serif';
    g.textAlign = 'center';
    for (const pop of s.popups) {
      g.globalAlpha = Math.min(1, pop.life);
      g.fillStyle = pop.color;
      g.fillText(pop.text, pop.x, pop.y);
    }
    // The fishing bobber: ripples on the water, dipping when a fish bites.
    const cast = view && view.fishing ? view.fishing.castInfo() : null;
    if (cast) {
      const ripple = (s.elapsed * 0.7) % 1;
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 2;
      for (let i = 0; i < 2; i += 1) {
        const r = 8 + ((ripple + i * 0.5) % 1) * 26;
        g.globalAlpha = 0.6 * (1 - ((ripple + i * 0.5) % 1));
        g.beginPath();
        g.ellipse(cast.x, cast.y, r, r * 0.45, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
      const dip = cast.phase === 'bite' ? Math.sin(cast.biteFrac * Math.PI) * 5 : Math.sin(s.elapsed * 2.4) * 1.5;
      g.fillStyle = '#ff5d3a';
      g.beginPath();
      g.arc(cast.x, cast.y + dip, 5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(cast.x, cast.y + dip - 2, 5, Math.PI, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    g.restore();
  }

  function drawLighting(s, camera, view) {
    const light = lightLevel(s.time);
    const darkness = 1 - light;
    if (darkness < 0.03 && s.fires.length === 0 && s.player.torchUntil <= s.elapsed) return;
    lg.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    lg.fillStyle = `rgba(8, 12, 34, ${0.82 * darkness})`;
    lg.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    // Cut holes for every light, so the night is dark except where it burns.
    lg.globalCompositeOperation = 'destination-out';
    const holes = [];
    for (const fire of s.fires) {
      holes.push({ x: fire.x - camera.x, y: fire.y - camera.y, r: FIRE_LIGHT_RADIUS });
    }
    if (s.player.torchUntil > s.elapsed) {
      holes.push({ x: s.player.x - camera.x, y: s.player.y - camera.y, r: TORCH_LIGHT_RADIUS });
    }
    // A small ring of sight follows the survivor even in the dark.
    const lamp = view && view.crafting && view.crafting.lanternOwned() ? LANTERN_LIGHT_BONUS : 0;
    holes.push({ x: s.player.x - camera.x, y: s.player.y - camera.y, r: 95 + lamp });
    for (const hole of holes) {
      const grad = lg.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = grad;
      lg.beginPath();
      lg.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
      lg.fill();
    }
    lg.globalCompositeOperation = 'source-over';
    g.drawImage(lightCanvas, 0, 0);
    // Warm glow spilling from each fire, drawn over the dark.
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const fire of s.fires) {
      const flick = 1 + Math.sin(s.elapsed * 9 + fire.born) * 0.08;
      const grad = g.createRadialGradient(
        fire.x - camera.x, fire.y - camera.y, 8,
        fire.x - camera.x, fire.y - camera.y, FIRE_LIGHT_RADIUS * 0.85 * flick,
      );
      grad.addColorStop(0, 'rgba(255, 170, 60, 0.28)');
      grad.addColorStop(1, 'rgba(255, 170, 60, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(fire.x - camera.x, fire.y - camera.y, FIRE_LIGHT_RADIUS * 0.85 * flick, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    // Fireflies drift through the dark.
    if (isNight(s.time)) {
      for (const fly of s.fireflies) {
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(s.elapsed * 2 + fly.phase));
        g.fillStyle = `rgba(190, 255, 120, ${tw})`;
        g.beginPath();
        g.arc(fly.x - camera.x + Math.sin(s.elapsed + fly.phase) * 12, fly.y - camera.y + Math.cos(s.elapsed * 0.7 + fly.phase) * 8, 2.5, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Rain streaks, in screen space — slanted by the wind.
    if (s.rain.active) {
      const slant = 4 + (view && view.weather ? view.weather.windSpeed() * 0.35 : 0);
      g.strokeStyle = 'rgba(180, 200, 230, 0.4)';
      g.lineWidth = 1.5;
      for (const drop of s.rain.drops) {
        const sx = drop.x - camera.x;
        const sy = drop.y - camera.y;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + slant, sy + 14);
        g.stroke();
      }
    }
    // Fog: pale at dawn and dusk, thicker in a storm, heaviest at the
    // edges of sight — the valley closes in around the survivor.
    const fog = view && view.weather ? view.weather.fogLevel(s) : 0;
    if (fog > 0.02) {
      g.fillStyle = `rgba(205, 214, 222, ${fog * 0.26})`;
      g.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      const fogGrad = g.createRadialGradient(640, 360, 170, 640, 360, 640);
      fogGrad.addColorStop(0, 'rgba(205, 214, 222, 0)');
      fogGrad.addColorStop(1, `rgba(205, 214, 222, ${fog * 0.38})`);
      g.fillStyle = fogGrad;
      g.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
    // Lightning: a storm strike whites out the valley for a blink.
    const flash = view && view.weather ? view.weather.flashLevel(s) : 0;
    if (flash > 0) {
      g.fillStyle = `rgba(230, 235, 255, ${flash * 0.22})`;
      g.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
  }

  function drawHud(s, view) {
    const p = s.player;
    const night = isNight(s.time);
    // Top bar: health, hunger, day and clock, score. A low bar warns:
    // it pulses amber-red so a glance is enough, even mid-fight.
    const hpLow = p.hp <= HP_WARNING;
    const foodLow = p.hunger <= HUNGER_WARNING;
    const warnPulse = 0.65 + 0.35 * Math.sin(s.elapsed * 6);
    drawBar(g, 16, 14, 250, 22, p.hp / 100, hpLow ? `rgba(255, 70, 50, ${warnPulse})` : '#d8443a', 'HP', `${Math.ceil(p.hp)}`);
    drawBar(g, 16, 42, 250, 22, p.hunger / 100, foodLow ? `rgba(255, 150, 40, ${warnPulse})` : '#e08a2e', 'FOOD', `${Math.ceil(p.hunger)}`);
    g.fillStyle = 'rgba(10, 14, 10, 0.72)';
    roundRect(g, 500, 12, 280, 52, 8);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = '700 20px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(night ? `NIGHT ${s.day}` : `DAY ${s.day}`, 640, 30);
    g.font = '600 15px system-ui, sans-serif';
    g.fillStyle = night ? '#aab8ff' : '#ffe9a8';
    g.fillText(`${world.clockText()}  ${night ? 'Wolves hunt' : 'Gather & build'}`, 640, 52);
    g.fillStyle = 'rgba(10, 14, 10, 0.72)';
    roundRect(g, 1014, 12, 250, 52, 8);
    g.fill();
    g.fillStyle = '#ffd27a';
    g.font = '700 20px system-ui, sans-serif';
    g.fillText(`SCORE ${s.score}`, 1139, 30);
    g.fillStyle = '#ffffff';
    g.font = '600 14px system-ui, sans-serif';
    g.fillText(`Wolves slain ${s.kills}   •   Best ${view.bestDays} day${view.bestDays === 1 ? '' : 's'}`, 1139, 52);
    // Objective line under the bars.
    g.textAlign = 'left';
    g.font = '600 15px system-ui, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fillText(`» ${s.objective}`, 16, 88);
    // Wolf warning.
    let nearestWolf = null;
    let nearestD = Infinity;
    for (const w of s.wolves) {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < nearestD) {
        nearestD = d;
        nearestWolf = w;
      }
    }
    if (nearestWolf && nearestD < 460) {
      const pulse = 0.6 + 0.4 * Math.sin(s.elapsed * 6);
      g.fillStyle = `rgba(255, 70, 50, ${pulse})`;
      g.font = '700 17px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('! WOLF NEAR — stay in the firelight or fight!', 640, 92);
      g.textAlign = 'left';
    }
    // A fire burning low warns in amber, and a lit torch shows its
    // remaining seconds — both are the night's countdowns.
    const lowFire = s.fires.find((f) => f.fuel <= FIRE_FUEL_LOW);
    if (lowFire) {
      const pulse = 0.6 + 0.4 * Math.sin(s.elapsed * 6);
      g.fillStyle = `rgba(255, 179, 71, ${pulse})`;
      g.font = '700 16px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('FIRE BURNING LOW — press F near it to feed wood', 640, 114);
      g.textAlign = 'left';
    }
    if (s.player.torchUntil > s.elapsed) {
      g.fillStyle = 'rgba(255, 240, 180, 0.9)';
      g.font = '600 14px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(`Torch: ${Math.ceil(s.player.torchUntil - s.elapsed)} s of light left`, 640, 134);
      g.textAlign = 'left';
    }
    // A storm warns in steel blue: fires burn faster under it.
    if (view.weather && view.weather.isStorm()) {
      const pulse = 0.6 + 0.4 * Math.sin(s.elapsed * 5);
      g.fillStyle = `rgba(150, 190, 235, ${pulse})`;
      g.font = '700 16px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('STORM — fires burn faster, the fog thickens', 640, 156);
      g.textAlign = 'left';
    }
    // The upgrade menu, left side under the objective: four crafts
    // on keys 4-7, with cost and whether each is owned or affordable.
    if (view.crafting) {
      const lines = view.crafting.menuLines(s);
      const mx = 16;
      const my = 120;
      const mw = 430;
      const mh = 26 + lines.length * 19;
      g.fillStyle = 'rgba(12, 14, 10, 0.72)';
      roundRect(g, mx, my, mw, mh, 8);
      g.fill();
      g.strokeStyle = 'rgba(216, 192, 138, 0.5)';
      g.lineWidth = 1;
      roundRect(g, mx, my, mw, mh, 8);
      g.stroke();
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.font = 'bold 13px sans-serif';
      g.fillStyle = '#ffd27a';
      g.fillText('UPGRADES — press 4-7', mx + 10, my + 18);
      g.font = '12px sans-serif';
      lines.forEach((line, i) => {
        g.fillStyle = line.includes('OWNED') ? '#9ec98a' : '#e8e0d0';
        g.fillText(line, mx + 10, my + 40 + i * 19);
      });
    }
    // The quest log, top right under the score: three jobs at a time.
    if (view.quests) {
      const lines = view.quests.panelLines();
      const qx = 1014;
      const qy = 76;
      const qw = 250;
      const qh = 26 + lines.length * 21;
      g.fillStyle = 'rgba(10, 14, 10, 0.72)';
      roundRect(g, qx, qy, qw, qh, 8);
      g.fill();
      g.textAlign = 'left';
      lines.forEach((line, i) => {
        const isHeader = i === 0;
        const isDone = line.startsWith('DONE');
        g.fillStyle = isHeader ? '#ffd27a' : isDone ? '#8ad88a' : '#ffffff';
        g.font = isHeader ? '700 14px system-ui, sans-serif' : '600 13px system-ui, sans-serif';
        g.fillText(line, qx + 12, qy + 20 + i * 21);
      });
    }
    // Danger vignette when hurt or hunted.
    const danger = Math.max(s.flash * 0.5, nearestWolf && nearestD < 260 ? 0.35 : 0);
    if (danger > 0.02) {
      const grad = g.createRadialGradient(640, 360, 260, 640, 360, 620);
      grad.addColorStop(0, 'rgba(200,0,0,0)');
      grad.addColorStop(1, `rgba(200,0,0,${danger})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
    // Inventory bar along the bottom.
    const slotW = 118;
    const barW = INV_SLOTS.length * slotW + 16;
    const barX = 16;
    const barY = VIEW_HEIGHT - 62;
    g.fillStyle = 'rgba(10, 14, 10, 0.72)';
    roundRect(g, barX, barY, barW, 50, 8);
    g.fill();
    INV_SLOTS.forEach((slot, i) => {
      const x = barX + 8 + i * slotW;
      drawIcon(g, slot.key, x + 16, barY + 25, 26);
      g.fillStyle = '#ffffff';
      g.font = '700 16px system-ui, sans-serif';
      g.textAlign = 'left';
      g.fillText(`${slot.label} ×${s.inv[slot.key]}`, x + 34, barY + 25);
    });
    // Craft buttons, bottom right — clickable, greyed out when unaffordable.
    const buttons = [
      { kind: 'campfire', label: '1  Campfire', cost: `${COST_CAMPFIRE.wood} wood + ${COST_CAMPFIRE.stone} stone`, ok: s.inv.wood >= COST_CAMPFIRE.wood && s.inv.stone >= COST_CAMPFIRE.stone },
      { kind: 'shelter', label: '2  Shelter', cost: `${COST_SHELTER.wood} wood`, ok: s.inv.wood >= COST_SHELTER.wood },
      { kind: 'torch', label: '3  Torch', cost: `${COST_TORCH.wood} wood`, ok: s.inv.wood >= COST_TORCH.wood },
    ];
    view.craftButtons = [];
    buttons.forEach((button, i) => {
      const w = 218;
      const h = 50;
      const x = VIEW_WIDTH - 16 - w;
      const by = VIEW_HEIGHT - 62 - (buttons.length - 1 - i) * (h + 8);
      g.fillStyle = button.ok ? 'rgba(40, 70, 40, 0.88)' : 'rgba(20, 24, 20, 0.72)';
      roundRect(g, x, by, w, h, 8);
      g.fill();
      g.strokeStyle = button.ok ? '#7ac74f' : 'rgba(255,255,255,0.25)';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = button.ok ? '#d8ffd0' : '#9a9a9a';
      g.font = '700 15px system-ui, sans-serif';
      g.textAlign = 'left';
      g.fillText(button.label, x + 12, by + 19);
      g.fillStyle = button.ok ? '#ffffff' : '#8a8a8a';
      g.font = '600 12px system-ui, sans-serif';
      g.fillText(button.cost, x + 12, by + 37);
      view.craftButtons.push({ kind: button.kind, x, y: by, w, h });
    });
    // Controls hint, just above the inventory bar.
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.font = '600 12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('WASD / arrows move  •  click or Space to gather & fight  •  E eat  •  F feed the fire  •  G fish at the pond  •  R rest in shelter  •  P pause', 640, VIEW_HEIGHT - 72);
    g.textAlign = 'left';
  }

  function drawPanel(title, lines, accent) {
    g.fillStyle = 'rgba(8, 10, 16, 0.72)';
    g.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    g.fillStyle = 'rgba(16, 22, 16, 0.92)';
    roundRect(g, 340, 130, 600, 440, 14);
    g.fill();
    g.strokeStyle = accent;
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = accent;
    g.font = '700 44px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(title, 640, 200);
    g.fillStyle = '#ffffff';
    g.font = '600 17px system-ui, sans-serif';
    let y = 258;
    for (const line of lines) {
      g.fillText(line, 640, y);
      y += 34;
    }
    g.textAlign = 'left';
  }

  function draw(view) {
    const s = view.world.state;
    const camera = cameraFor(s);
    view.camera = camera;
    g.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    drawWorld(s, camera, view);
    drawLighting(s, camera, view);
    if (view.screen === SCREEN_PLAY || view.screen === SCREEN_PAUSED) {
      drawHud(s, view);
    }
    if (view.screen === SCREEN_TITLE) {
      g.fillStyle = 'rgba(8, 10, 16, 0.55)';
      g.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      g.fillStyle = '#ffd27a';
      g.font = '700 84px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('EMBERFALL', 640, 220);
      g.fillStyle = '#ffffff';
      g.font = '600 26px system-ui, sans-serif';
      g.fillText('Survive the Long Night', 640, 268);
      g.font = '600 17px system-ui, sans-serif';
      g.fillStyle = '#e8e8e8';
      const lines = [
        'Chop wood. Mine stone. Pick berries. Eat, or go hungry.',
        'Build a campfire before dark — its light is the only wall the wolves respect.',
        'Raise a shelter to rest through the night. Slay wolves for meat and hide.',
        'Survive 3 days. The night is coming.',
        '',
        'WASD / arrows move  •  click or Space to gather & fight  •  E eat  •  F feed the fire  •  1 / 2 / 3 craft',
        'G fish at the pond — cast, wait for the bite, strike in time  •  R rest in a shelter at night  •  P pause  •  4-7 craft upgrades',
      ];
      let y = 330;
      for (const line of lines) {
        g.fillText(line, 640, y);
        y += 32;
      }
      const pulse = 0.6 + 0.4 * Math.sin(s.elapsed * 3);
      g.fillStyle = `rgba(255, 210, 122, ${pulse})`;
      g.font = '700 22px system-ui, sans-serif';
      g.fillText('Press Space or click to begin', 640, 590);
      if (view.bestDays > 0) {
        g.fillStyle = '#ffffff';
        g.font = '600 16px system-ui, sans-serif';
        g.fillText(`Best: survived ${view.bestDays} day${view.bestDays === 1 ? '' : 's'}`, 640, 624);
      }
      g.textAlign = 'left';
    } else if (view.screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The valley waits. Press P to keep surviving.'], '#9ab8ff');
    } else if (view.screen === SCREEN_OVER) {
      const stats = view.stats ?? { days: s.day, score: s.score, kills: s.kills, gathered: s.gathered };
      drawPanel('THE WILD CLAIMS YOU', [
        `You survived ${stats.days} day${stats.days === 1 ? '' : 's'} in Emberfall.`,
        `Score ${stats.score}  •  ${stats.gathered} things gathered  •  ${stats.kills} wolves slain`,
        `Best: ${view.bestDays} day${view.bestDays === 1 ? '' : 's'}`,
        `Run: ${stats.deer ?? 0} deer hunted  •  ${stats.fish ?? 0} fish caught  •  ${stats.quests ?? 0} quests done  •  best score ${stats.bestScore ?? stats.score}`,
        '',
        'Press Space to try again',
      ], '#ff6a5d');
    } else if (view.screen === SCREEN_WIN) {
      const stats = view.stats ?? { days: s.day, score: s.score, kills: s.kills, gathered: s.gathered };
      drawPanel('YOU SURVIVED!', [
        `Three days and three nights — Emberfall is yours.`,
        `Score ${stats.score}  •  ${stats.gathered} things gathered  •  ${stats.kills} wolves slain`,
        `Best: ${view.bestDays} day${view.bestDays === 1 ? '' : 's'}`,
        `Run: ${stats.deer ?? 0} deer hunted  •  ${stats.fish ?? 0} fish caught  •  ${stats.quests ?? 0} quests done  •  best score ${stats.bestScore ?? stats.score}`,
        '',
        'Press Space to play again',
      ], '#ffd27a');
    }
  }

  return { draw };
}
