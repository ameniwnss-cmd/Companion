import { px } from './draw-pixel';
import { hash } from './hash';
import { LevelMap, tileAt } from './level-map';
import { Biome } from './levels';
import { PAL } from './palette';
import { TILE, VIEW_WIDTH } from './types';
import { World } from './world';

export function drawTerrain(c: CanvasRenderingContext2D, world: World, cam: number): void {
  const { map, frame } = world;
  const b = world.level.biome;
  const x0 = Math.max(0, Math.floor(cam / TILE) - 1);
  const x1 = Math.min(map.cols, x0 + VIEW_WIDTH / TILE + 3);
  for (let ty = 0; ty < map.rows; ty++) {
    for (let tx = x0; tx < x1; tx++) {
      const t = tileAt(map, tx, ty);
      const X = tx * TILE;
      const Y = ty * TILE;
      if (t === '#') drawGround(c, map, b, tx, ty, X, Y);
      else if (t === '=') drawPlank(c, map, tx, ty, X, Y);
      else if (t === '^') drawSpikes(c, X, Y);
    }
  }

  for (const cr of map.crumbles) {
    if (cr.state === 'gone') {
      if (cr.timer < 35 && Math.floor(cr.timer / 4) % 2 === 0) {
        c.globalAlpha = 0.35;
        px(c, cr.tx * TILE + 1, cr.ty * TILE, TILE - 2, 7, b.stoneL);
        c.globalAlpha = 1;
      }
      continue;
    }
    const jx = cr.state === 'shaking' ? (frame % 2 === 0 ? -1 : 1) : 0;
    const X = cr.tx * TILE + jx,
      Y = cr.ty * TILE;
    px(c, X, Y, TILE, 7, b.stone);
    px(c, X, Y, TILE, 2, b.grass);
    px(c, X + 4, Y + 2, 1, 5, PAL.ink);
    px(c, X + 11, Y + 1, 1, 6, PAL.ink);
    px(c, X + 5, Y + 4, 6, 1, b.stoneD);
  }

  for (const m of map.movers) {
    px(c, m.x, m.y, m.w, m.h, PAL.wood);
    px(c, m.x, m.y, m.w, 1, PAL.amberL);
    px(c, m.x + 2, m.y + m.h, 4, 2, PAL.teal);
    px(c, m.x + m.w - 6, m.y + m.h, 4, 2, PAL.teal);
  }

  for (const bm of map.bouncers) {
    const X = bm.tx * TILE,
      Y = bm.ty * TILE;
    const sq = bm.squish > 0 ? Math.min(3, Math.ceil(bm.squish / 3)) : 0;
    px(c, X + 5, Y + 8 + sq, 6, 8 - sq, PAL.cream);
    px(c, X + 1, Y + 3 + sq, 14, 6, PAL.rose);
    px(c, X + 3, Y + 1 + sq, 10, 3, PAL.rose);
    px(c, X + 4, Y + 3 + sq, 2, 2, PAL.cream);
    px(c, X + 10, Y + 4 + sq, 2, 2, PAL.cream);
    px(c, X + 7, Y + 2 + sq, 2, 1, PAL.cream);
  }
}

function drawGround(
  c: CanvasRenderingContext2D,
  map: LevelMap,
  b: Biome,
  tx: number,
  ty: number,
  X: number,
  Y: number,
) {
  px(c, X, Y, TILE, TILE, b.stone);
  for (let py = 4; py < 14; py += 4) {
    for (let pxo = 2; pxo < 14; pxo += 5) {
      const r = hash(tx * 7 + pxo, ty * 11 + py);
      if (r > 0.55) px(c, X + pxo, Y + py, 2, 2, b.stoneL);
      else if (r < 0.28) px(c, X + pxo, Y + py, 2, 2, b.stoneD);
    }
  }
  if (tileAt(map, tx, ty - 1) !== '#') {
    px(c, X, Y, TILE, 4, b.grass);
    px(c, X, Y, TILE, 1, b.grassL);
    for (let i = 0; i < 4; i++) {
      if (hash(tx * 4 + i, ty) > 0.45) px(c, X + i * 4 + 1, Y + 4, 2, 2, b.grass);
    }
    const dec = hash(tx, ty);
    if (dec > 0.84) {
      px(c, X + 5, Y - 2, 1, 2, b.grassL);
      px(c, X + 5, Y - 3, 2, 1, dec > 0.92 ? PAL.rose : PAL.goldL);
    }
  }
}

function drawPlank(
  c: CanvasRenderingContext2D,
  map: LevelMap,
  tx: number,
  ty: number,
  X: number,
  Y: number,
) {
  px(c, X, Y, TILE, 5, PAL.wood);
  px(c, X, Y, TILE, 1, PAL.woodL);
  px(c, X, Y + 4, TILE, 1, PAL.woodD);
  px(c, X + (hash(tx, ty) > 0.5 ? 5 : 11), Y + 1, 1, 3, PAL.ink);
  if (tileAt(map, tx - 1, ty) !== '=') px(c, X + 1, Y + 5, 2, 4, PAL.woodD);
  if (tileAt(map, tx + 1, ty) !== '=') px(c, X + 13, Y + 5, 2, 4, PAL.woodD);
}

function drawSpikes(c: CanvasRenderingContext2D, X: number, Y: number) {
  for (let i = 0; i < 3; i++) {
    const bx = X + 1 + i * 5;
    px(c, bx + 2, Y + 9, 1, 2, PAL.spike);
    px(c, bx + 1, Y + 11, 3, 2, PAL.spike);
    px(c, bx, Y + 13, 5, 3, PAL.spike);
    px(c, bx + 3, Y + 12, 1, 4, PAL.spikeD);
  }
}
