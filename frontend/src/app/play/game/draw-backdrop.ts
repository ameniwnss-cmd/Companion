import { px } from './draw-pixel';
import { hash } from './hash';
import { Biome } from './levels';
import { PAL } from './palette';
import { VIEW_HEIGHT, VIEW_WIDTH } from './types';

export function drawBackdrop(
  c: CanvasRenderingContext2D,
  b: Biome,
  frame: number,
  camX: number,
): void {
  px(c, 0, 0, VIEW_WIDTH, 64, b.sky0);
  px(c, 0, 64, VIEW_WIDTH, 64, b.sky1);
  px(c, 0, 128, VIEW_WIDTH, 64, b.sky2);
  for (let x = 0; x < VIEW_WIDTH; x += 2) {
    const odd = (x >> 1) & 1;
    px(c, x, 58 + odd * 2, 1, 1, b.sky1);
    px(c, x, 62 + odd, 1, 1, b.sky1);
    px(c, x, 66 + odd * 2, 1, 1, b.sky0);
    px(c, x, 122 + odd * 2, 1, 1, b.sky2);
    px(c, x, 126 + odd, 1, 1, b.sky2);
    px(c, x, 130 + odd * 2, 1, 1, b.sky1);
  }

  for (let i = 0; i < 42; i++) {
    const sx = (((hash(i, 11) * VIEW_WIDTH - camX * 0.06) % VIEW_WIDTH) + VIEW_WIDTH) % VIEW_WIDTH;
    const sy = 6 + hash(i, 23) * 86;
    const tw = Math.sin(frame / 18 + i * 1.7);
    const col = i % 7 === 0 ? PAL.rose : i % 5 === 0 ? PAL.tealL : PAL.cream;
    if (i % 6 === 0 && tw > 0.25) {
      px(c, sx, sy - 1, 1, 3, col);
      px(c, sx - 1, sy, 3, 1, col);
    } else if (tw > -0.3) {
      px(c, sx, sy, 1, 1, col);
    }
  }

  c.fillStyle = 'rgba(255, 226, 150, 0.08)';
  c.beginPath();
  c.arc(266, 34, 28, 0, Math.PI * 2);
  c.fill();
  px(c, 258, 26, 14, 14, PAL.amberL);
  px(c, 256, 28, 18, 10, PAL.amberL);
  px(c, 260, 24, 10, 18, PAL.amberL);
  px(c, 265, 25, 8, 12, b.sky0);
  px(c, 263, 27, 12, 8, b.sky0);
  px(c, 267, 23, 6, 14, b.sky0);

  for (let i = 0; i < 5; i++) {
    const cx =
      ((((i * 88 - camX * 0.14 - frame * 0.05) % (VIEW_WIDTH + 64)) + VIEW_WIDTH + 64) %
        (VIEW_WIDTH + 64)) -
      32;
    const cy = 22 + (i % 3) * 18;
    px(c, cx + 6, cy, 12, 4, PAL.cloud);
    px(c, cx + 2, cy + 4, 22, 5, PAL.cloud);
    px(c, cx, cy + 7, 28, 3, PAL.cloudS);
    px(c, cx + 10, cy - 3, 6, 3, PAL.cloud);
  }

  drawTrees(c, camX, 0.22, b.far, 106, 42);
  drawTrees(c, camX, 0.45, b.mid, 126, 30);
}

function drawTrees(
  c: CanvasRenderingContext2D,
  camX: number,
  depth: number,
  col: string,
  baseY: number,
  spacing: number,
) {
  const off = camX * depth;
  const start = Math.floor(off / spacing) - 1;
  for (let i = start; i < start + VIEW_WIDTH / spacing + 3; i++) {
    const x = i * spacing - off;
    const h = 26 + hash(i, depth * 100) * 36;
    const w = 16 + hash(i, 7) * 14;
    px(c, x + w / 2 - 2, baseY, 4, VIEW_HEIGHT, col);
    for (let k = 0; k < 4; k++) {
      const ww = Math.max(4, w * (0.35 + k * 0.22));
      px(c, x + (w - ww) / 2, baseY - h + k * 10, ww, 12, col);
    }
  }
  px(c, 0, baseY + 18, VIEW_WIDTH, VIEW_HEIGHT, col);
}
