import { LevelMap, tileAt } from './level-map';
import { LEGEND } from './levels';
import { Player, TILE } from './types';

function touchedTiles(player: Player): [number, number][] {
  const tiles: [number, number][] = [];
  const bottom = Math.ceil((player.y + player.h) / TILE) - 1;
  const right = Math.ceil((player.x + player.w) / TILE) - 1;
  for (let ty = Math.floor(player.y / TILE); ty <= bottom; ty++) {
    for (let tx = Math.floor(player.x / TILE); tx <= right; tx++) {
      tiles.push([tx, ty]);
    }
  }
  return tiles;
}

export function moveSideways(player: Player, map: LevelMap): void {
  player.x += player.vx;
  for (const [tx, ty] of touchedTiles(player)) {
    if (tileAt(map, tx, ty) !== LEGEND.ground) {
      continue;
    }
    if (player.vx > 0) {
      player.x = tx * TILE - player.w;
    } else if (player.vx < 0) {
      player.x = (tx + 1) * TILE;
    }
    player.vx = 0;
    player.dashTimer = 0;
  }
}

export function moveVertically(player: Player, map: LevelMap, dropping: boolean): void {
  const previousBottom = player.y + player.h;
  player.y += player.vy;
  player.onGround = false;
  for (const [tx, ty] of touchedTiles(player)) {
    const tile = tileAt(map, tx, ty);
    if (tile === LEGEND.ground) {
      if (player.vy > 0) {
        player.y = ty * TILE - player.h;
        player.onGround = true;
      } else if (player.vy < 0) {
        player.y = (ty + 1) * TILE;
      }
      player.vy = 0;
    } else if (
      tile === LEGEND.plank &&
      player.vy >= 0 &&
      !dropping &&
      previousBottom <= ty * TILE + 0.5
    ) {
      player.y = ty * TILE - player.h;
      player.vy = 0;
      player.onGround = true;
    }
  }
}

export function touchesSpikes(player: Player, map: LevelMap): number | null {
  for (const [tx, ty] of touchedTiles(player)) {
    const pointed =
      player.x < tx * TILE + 13 &&
      player.x + player.w > tx * TILE + 3 &&
      player.y + player.h > ty * TILE + 9;
    if (tileAt(map, tx, ty) === LEGEND.spikes && pointed) {
      return tx * TILE + TILE / 2;
    }
  }
  return null;
}
