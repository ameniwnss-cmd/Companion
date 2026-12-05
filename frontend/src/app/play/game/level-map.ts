import { LEGEND, LevelDef } from './levels';
import {
  BounceCap,
  Checkpoint,
  CrumbleTile,
  Monster,
  MonsterKind,
  MovingPlatform,
  Pickup,
  Point,
  TILE,
} from './types';

export interface LevelMap {
  cols: number;
  rows: number;
  grid: readonly string[];
  spawn: Point;
  door: Point;
  monsters: Monster[];
  orbs: Pickup[];
  golden: Pickup | null;
  hearts: Pickup[];
  checkpoints: Checkpoint[];
  crumbles: CrumbleTile[];
  movers: MovingPlatform[];
  bouncers: BounceCap[];
}

const MONSTERS: Record<string, { kind: MonsterKind; speed: number }> = {
  [LEGEND.slime]: { kind: 'slime', speed: -0.55 },
  [LEGEND.ember]: { kind: 'ember', speed: -1.15 },
  [LEGEND.bat]: { kind: 'bat', speed: -0.75 },
  [LEGEND.hopper]: { kind: 'hopper', speed: -0.55 },
  [LEGEND.beetle]: { kind: 'beetle', speed: -0.6 },
};

const TERRAIN: readonly string[] = [LEGEND.ground, LEGEND.plank, LEGEND.spikes];

function monsterAt(
  kind: MonsterKind,
  speed: number,
  x: number,
  y: number,
  column: number,
): Monster {
  return {
    kind,
    x: x + 2,
    y: y + (kind === 'bat' ? 2 : 6),
    w: 12,
    h: 10,
    vx: speed,
    vy: 0,
    baseY: y + 2,
    alive: true,
    squash: 0,
    timer: 0,
    armored: false,
    phase: column * 0.7,
  };
}

function place(map: LevelMap, symbol: string, tx: number, ty: number): void {
  const x = tx * TILE;
  const y = ty * TILE;
  const centre = { x: x + TILE / 2, y: y + TILE / 2, taken: false };
  const monster = MONSTERS[symbol];
  if (monster) {
    map.monsters.push(monsterAt(monster.kind, monster.speed, x, y, tx));
    return;
  }
  switch (symbol) {
    case LEGEND.player:
      map.spawn = { x: x + 3, y: y + 2 };
      break;
    case LEGEND.door:
      map.door = { x, y };
      break;
    case LEGEND.orb:
      map.orbs.push(centre);
      break;
    case LEGEND.golden:
      map.golden = centre;
      break;
    case LEGEND.heart:
      map.hearts.push(centre);
      break;
    case LEGEND.checkpoint:
      map.checkpoints.push({ x, y, lit: false });
      break;
    case LEGEND.crumble:
      map.crumbles.push({ tx, ty, state: 'solid', timer: 0 });
      break;
    case LEGEND.bouncer:
      map.bouncers.push({ tx, ty, squish: 0 });
      break;
    case LEGEND.mover:
      map.movers.push({ x, y, startX: x, w: 32, h: 6, vx: 0.7, range: 48 });
      break;
  }
}

export function parseLevel(level: LevelDef): LevelMap {
  const lines = [...level.rows, level.rows[level.rows.length - 1] ?? ''];
  const cols = Math.max(...lines.map((line) => line.length));
  const map: LevelMap = {
    cols,
    rows: lines.length,
    grid: lines.map((line) =>
      Array.from({ length: cols }, (_, x) => (TERRAIN.includes(line[x]) ? line[x] : '.')).join(''),
    ),
    spawn: { x: 0, y: 0 },
    door: { x: -TILE * 10, y: 0 },
    monsters: [],
    orbs: [],
    golden: null,
    hearts: [],
    checkpoints: [],
    crumbles: [],
    movers: [],
    bouncers: [],
  };
  lines.forEach((line, ty) => [...line].forEach((symbol, tx) => place(map, symbol, tx, ty)));
  return map;
}

export function tileAt(map: LevelMap, tx: number, ty: number): string {
  if (tx < 0 || tx >= map.cols) {
    return LEGEND.ground;
  }
  return map.grid[ty]?.[tx] ?? '.';
}

export function isFloor(tile: string): boolean {
  return tile === LEGEND.ground || tile === LEGEND.plank;
}
