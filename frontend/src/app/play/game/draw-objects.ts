import { px } from './draw-pixel';
import { PAL } from './palette';
import { World } from './world';

export function drawObjects(c: CanvasRenderingContext2D, world: World): void {
  const { map, frame } = world;
  const b = world.level.biome;
  const d = map.door;
  const glow = 0.24 + 0.14 * Math.sin(frame / 14);
  c.fillStyle = `rgba(255, 212, 71, ${glow})`;
  c.fillRect(d.x - 5, d.y - 16, 26, 34);
  px(c, d.x, d.y - 11, 16, 27, b.stoneD);
  px(c, d.x + 1, d.y - 10, 14, 26, b.stoneL);
  px(c, d.x + 3, d.y - 8, 10, 24, PAL.wood);
  px(c, d.x + 4, d.y - 6, 8, 20, PAL.woodD);
  px(c, d.x + 5, d.y - 4, 6, 8, PAL.teal);
  px(c, d.x + 6, d.y - 3, 4, 5, PAL.tealL);
  px(c, d.x + 10, d.y + 6, 2, 2, PAL.gold);
  px(c, d.x + 6, d.y - 18, 4, 6, PAL.amber);
  px(c, d.x + 7, d.y - 17, 2, 4, PAL.goldL);

  for (const cp of map.checkpoints) {
    px(c, cp.x + 7, cp.y - 2, 2, 18, PAL.woodL);
    const fc = cp.lit ? PAL.teal : b.stoneL;
    const wave = cp.lit ? Math.round(Math.sin(frame / 7)) : 0;
    px(c, cp.x + 9, cp.y - 1 + wave, 6, 4, fc);
    px(c, cp.x + 9, cp.y + 3, 4, 1, fc);
    if (cp.lit) {
      c.fillStyle = 'rgba(69, 227, 198, 0.28)';
      c.beginPath();
      c.arc(cp.x + 8, cp.y, 7, 0, Math.PI * 2);
      c.fill();
    }
  }

  for (const o of map.orbs) {
    if (o.taken) continue;
    const bob = Math.sin(frame / 11 + o.x * 0.2) * 1.6;
    c.fillStyle = 'rgba(69, 227, 198, 0.25)';
    c.beginPath();
    c.arc(o.x, o.y + bob, 6, 0, Math.PI * 2);
    c.fill();
    px(c, o.x - 3, o.y - 2 + bob, 6, 4, PAL.teal);
    px(c, o.x - 2, o.y - 3 + bob, 4, 6, PAL.teal);
    px(c, o.x - 1, o.y - 2 + bob, 2, 2, PAL.tealL);
  }

  if (map.golden && !map.golden.taken) {
    const g = map.golden;
    const bob = Math.sin(frame / 9) * 2.5;
    const wing = Math.floor(frame / 4) % 2;
    c.fillStyle = 'rgba(255, 212, 71, 0.32)';
    c.beginPath();
    c.arc(g.x, g.y + bob, 8, 0, Math.PI * 2);
    c.fill();
    px(c, g.x - 5, g.y - 2 + bob - wing, 3, 2, PAL.goldL);
    px(c, g.x + 2, g.y - 2 + bob - wing, 3, 2, PAL.goldL);
    px(c, g.x - 2, g.y - 2 + bob, 4, 5, PAL.gold);
    px(c, g.x - 1, g.y - 1 + bob, 2, 2, PAL.goldL);
  }
}
