import { isFloor, LevelMap, tileAt } from './level-map';
import { LEGEND } from './levels';
import { PAL } from './palette';
import { Monster, MonsterKind, TILE } from './types';

export const MONSTER_POINTS: Record<MonsterKind, number> = {
  slime: 60,
  ember: 100,
  bat: 110,
  hopper: 90,
  beetle: 140,
};

export const MONSTER_COLORS: Record<MonsterKind, string> = {
  slime: PAL.slime,
  ember: PAL.ember,
  bat: PAL.bat,
  hopper: PAL.hopper,
  beetle: PAL.slime,
};

function fly(monster: Monster, map: LevelMap, frame: number): void {
  monster.x += monster.vx;
  monster.y = monster.baseY + Math.sin(frame / 14 + monster.phase) * 11;
  const ahead = monster.vx > 0 ? monster.x + monster.w : monster.x;
  const wall = tileAt(map, Math.floor(ahead / TILE), Math.floor((monster.y + 4) / TILE));
  if (wall === LEGEND.ground || monster.timer > 110) {
    monster.vx *= -1;
    monster.timer = 0;
  }
}

function act(monster: Monster): void {
  if (monster.kind === 'beetle') {
    if (monster.timer > (monster.armored ? 75 : 110)) {
      monster.armored = !monster.armored;
      monster.timer = 0;
    }
  } else if (monster.kind === 'hopper' && monster.timer > 60 && monster.vy === 0) {
    monster.vy = -4.5;
    monster.timer = 0;
  } else if (monster.kind === 'ember' && monster.timer > 75 && monster.vy === 0) {
    monster.vy = -2.6;
    monster.timer = 0;
  }
}

function walk(monster: Monster, map: LevelMap): void {
  act(monster);
  if (!monster.armored) {
    monster.x += monster.vx;
  }
  monster.vy = Math.min(5, monster.vy + 0.25);
  monster.y += monster.vy;

  const footRow = Math.floor((monster.y + monster.h) / TILE);
  const middle = Math.floor((monster.x + monster.w / 2) / TILE);
  if (monster.vy >= 0 && isFloor(tileAt(map, middle, footRow))) {
    monster.y = footRow * TILE - monster.h;
    monster.vy = 0;
  }

  const ahead = monster.vx > 0 ? monster.x + monster.w : monster.x;
  const tx = Math.floor(ahead / TILE);
  const ty = Math.floor((monster.y + monster.h - 2) / TILE);
  const front = tileAt(map, tx, ty);
  const atLedge = monster.vy === 0 && !isFloor(tileAt(map, tx, ty + 1));
  if (front === LEGEND.ground || front === LEGEND.spikes || atLedge) {
    monster.vx *= -1;
  }
}

export function moveMonster(monster: Monster, map: LevelMap, frame: number): void {
  monster.timer++;
  if (monster.kind === 'bat') {
    fly(monster, map, frame);
  } else {
    walk(monster, map);
  }
}
