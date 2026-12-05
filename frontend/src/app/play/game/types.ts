export const TILE = 16;
export const VIEW_WIDTH = 320;
export const VIEW_HEIGHT = 192;
export const MAX_HEARTS = 5;
export const FRAMES_PER_SECOND = 60;

export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  w: number;
  h: number;
}

export type MonsterKind = 'slime' | 'ember' | 'bat' | 'hopper' | 'beetle';

export interface Monster extends Rect {
  kind: MonsterKind;
  vx: number;
  vy: number;
  baseY: number;
  alive: boolean;
  squash: number;
  timer: number;
  armored: boolean;
  phase: number;
}

export interface Pickup extends Point {
  taken: boolean;
}

export interface Checkpoint extends Point {
  lit: boolean;
}

export interface CrumbleTile {
  tx: number;
  ty: number;
  state: 'solid' | 'shaking' | 'gone';
  timer: number;
}

export interface MovingPlatform extends Rect {
  startX: number;
  vx: number;
  range: number;
}

export interface BounceCap {
  tx: number;
  ty: number;
  squish: number;
}

export interface Player extends Rect {
  vx: number;
  vy: number;
  onGround: boolean;
  coyote: number;
  facing: number;
  invulnerable: number;
  step: number;
  jumpsLeft: number;
  dashTimer: number;
  dashCooldown: number;
  dashDirection: number;
  squashY: number;
}

export interface Hud {
  hearts: number;
  orbs: number;
  totalOrbs: number;
  score: number;
  seconds: number;
  combo: number;
  golden: boolean;
  dashReady: boolean;
}

export interface RunResult {
  orbs: number;
  totalOrbs: number;
  score: number;
  timeMs: number;
  stars: number;
  hits: number;
  golden: boolean;
  maxCombo: number;
}

export type GameEvent =
  | { type: 'combo' | 'fever'; combo: number }
  | { type: 'hurt' | 'fell'; hearts: number }
  | { type: 'stomped'; monster: MonsterKind }
  | { type: 'golden' | 'checkpoint' | 'over' }
  | { type: 'completed'; result: RunResult };

export type SoundCue =
  | 'jump'
  | 'flutter'
  | 'dash'
  | 'bounce'
  | 'crumble'
  | 'clink'
  | 'orb'
  | 'golden'
  | 'stomp'
  | 'hurt'
  | 'heart'
  | 'checkpoint'
  | 'win';

export interface WorldHooks {
  emit(event: GameEvent): void;
  sound(cue: SoundCue, combo?: number): void;
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
