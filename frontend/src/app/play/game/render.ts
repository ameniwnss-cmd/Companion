import { drawHeart, drawMonster, drawPlayer } from './draw-actors';
import { drawBackdrop } from './draw-backdrop';
import { drawObjects } from './draw-objects';
import { px } from './draw-pixel';
import { drawTerrain } from './draw-terrain';
import { PAL } from './palette';
import { VIEW_HEIGHT, VIEW_WIDTH } from './types';
import { FEVER_COMBO, World } from './world';

function drawFireflies(c: CanvasRenderingContext2D, world: World): void {
  const { frame, cameraX: camX } = world;
  for (const f of world.effects.fireflies) {
    const fx = ((((f.x - camX * f.depth) % 2000) + 2000) % 2000) + camX;
    const fy = f.y + Math.sin(frame / 36 + f.phase) * 5;
    const a = 0.35 + 0.65 * Math.abs(Math.sin(frame / 26 + f.phase));
    c.fillStyle = `rgba(255, 226, 150, ${a * 0.28})`;
    c.fillRect(Math.round(fx) - 1, Math.round(fy) - 1, 3, 3);
    c.fillStyle = `rgba(255, 226, 150, ${a})`;
    c.fillRect(Math.round(fx), Math.round(fy), 1, 1);
  }
}

function drawEffects(c: CanvasRenderingContext2D, world: World): void {
  for (const q of world.effects.particles) {
    c.globalAlpha = q.life / q.max;
    px(c, q.x, q.y, q.size, q.size, q.color);
  }
  c.globalAlpha = 1;
  c.font = "bold 8px 'Pixelify Sans', monospace";
  for (const popup of world.effects.popups) {
    c.fillStyle = PAL.ink;
    c.fillText(popup.text, Math.round(popup.x) + 1, Math.round(popup.y) + 1);
    c.fillStyle = popup.color;
    c.fillText(popup.text, Math.round(popup.x), Math.round(popup.y));
  }
}

function drawVignette(c: CanvasRenderingContext2D): void {
  const x = VIEW_WIDTH / 2;
  const y = VIEW_HEIGHT / 2;
  const vignette = c.createRadialGradient(x, y, 90, x, y, 225);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(6,8,20,0.48)');
  c.fillStyle = vignette;
  c.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
}

export function renderWorld(c: CanvasRenderingContext2D, world: World): void {
  const { frame, cameraX, map, effects } = world;
  drawBackdrop(c, world.level.biome, frame, cameraX);

  const shakeX = effects.shake ? (Math.random() - 0.5) * 4 : 0;
  const shakeY = effects.shake ? (Math.random() - 0.5) * 4 : 0;
  const cam = Math.round(cameraX - shakeX);
  c.save();
  c.translate(-cam, Math.round(shakeY));

  drawFireflies(c, world);
  drawTerrain(c, world, cam);
  drawObjects(c, world);
  for (const heart of map.hearts) {
    if (!heart.taken) {
      drawHeart(c, heart.x - 4, heart.y - 4 + Math.sin(frame / 10) * 1.5);
    }
  }
  for (const monster of map.monsters) {
    drawMonster(c, monster, frame);
  }
  for (const image of effects.afterimages) {
    c.globalAlpha = (image.life / 12) * 0.45;
    px(c, image.x, image.y, 10, 14, PAL.teal);
  }
  c.globalAlpha = 1;
  drawPlayer(c, world.player, frame, world.combo >= FEVER_COMBO);
  drawEffects(c, world);
  c.restore();
  drawVignette(c);
}
