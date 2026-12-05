import { Input } from './controls';
import { Effects } from './effects';
import { LevelMap } from './level-map';
import { PAL } from './palette';
import { moveSideways, moveVertically } from './physics';
import { Player, Point, TILE, WorldHooks, overlaps } from './types';

function resting(at: Point): Player {
  return {
    x: at.x,
    y: at.y,
    w: 10,
    h: 14,
    vx: 0,
    vy: 0,
    onGround: false,
    coyote: 0,
    facing: 1,
    invulnerable: 0,
    step: 0,
    jumpsLeft: 2,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirection: 1,
    squashY: 0,
  };
}

export class Hero {
  readonly body: Player;
  private jumpBuffer = 0;
  private dashBuffer = 0;

  constructor(
    spawn: Point,
    private readonly map: LevelMap,
    private readonly effects: Effects,
    private readonly hooks: WorldHooks,
  ) {
    this.body = resting(spawn);
  }

  remember(input: Input): void {
    if (input.jumpPressed) {
      this.jumpBuffer = 7;
    }
    if (input.dashPressed) {
      this.dashBuffer = 6;
    }
  }

  respawn(at: Point): void {
    Object.assign(this.body, { ...resting(at), step: this.body.step, invulnerable: 60 });
  }

  move(input: Input): void {
    const player = this.body;
    const direction = Number(input.right) - Number(input.left);
    if (direction && player.dashTimer <= 0) {
      player.facing = direction;
    }
    this.startDash(direction);
    if (player.dashTimer > 0) {
      player.dashTimer--;
      player.vx = player.dashDirection * 4.8;
      player.vy = 0;
      this.effects.afterimages.push({ x: player.x, y: player.y, life: 12 });
    } else {
      player.vx += (direction * 2.15 - player.vx) * (player.onGround ? 0.32 : 0.16);
      player.coyote = player.onGround ? 6 : player.coyote - 1;
      this.jump();
      player.vy += 0.34;
      if (!input.jumpHeld && player.vy < 0) {
        player.vy += 0.42;
      }
      player.vy = Math.min(player.vy, 7);
    }

    for (const mover of this.map.movers) {
      mover.x += mover.vx;
      if (mover.x > mover.startX + mover.range || mover.x < mover.startX) {
        mover.vx *= -1;
      }
    }

    const wasOnGround = player.onGround;
    moveSideways(player, this.map);
    const previousBottom = player.y + player.h;
    moveVertically(player, this.map, input.down);
    this.standOnCrumbles(previousBottom, input.down);
    this.rideMovers(previousBottom, input.down);
    this.settle(wasOnGround);
  }

  private settle(wasOnGround: boolean): void {
    const player = this.body;
    if (player.onGround) {
      player.jumpsLeft = 2;
      if (!wasOnGround) {
        player.squashY = 1.8;
        this.effects.burst(player.x + 5, player.y + 14, PAL.cream, 4, 0.9);
      }
      if (Math.abs(player.vx) > 0.3) {
        player.step += 0.26;
      }
    }
    player.squashY *= 0.72;
    if (player.invulnerable > 0) {
      player.invulnerable--;
    }
  }

  private startDash(direction: number): void {
    const player = this.body;
    if (player.dashCooldown > 0) {
      player.dashCooldown--;
    }
    if (this.dashBuffer > 0) {
      this.dashBuffer--;
    }
    if (this.dashBuffer <= 0 || player.dashCooldown > 0 || player.dashTimer > 0) {
      return;
    }
    player.dashTimer = 8;
    player.dashCooldown = 36;
    player.dashDirection = direction || player.facing;
    player.facing = player.dashDirection;
    player.vy = 0;
    this.dashBuffer = 0;
    this.hooks.sound('dash');
    this.effects.burst(player.x + 5, player.y + 7, PAL.tealL, 8, 1.8);
  }

  private jump(): void {
    const player = this.body;
    if (this.jumpBuffer > 0) {
      this.jumpBuffer--;
    }
    if (this.jumpBuffer <= 0) {
      return;
    }
    if (player.coyote > 0) {
      player.vy = -6.2;
      player.coyote = 0;
      player.jumpsLeft = 1;
      player.onGround = false;
      this.hooks.sound('jump');
      this.effects.burst(player.x + 5, player.y + 14, PAL.cream, 5, 1.1);
    } else if (player.jumpsLeft > 0) {
      player.vy = -5.6;
      player.jumpsLeft--;
      this.hooks.sound('flutter');
      this.effects.burst(player.x + 5, player.y + 12, PAL.tealL, 8, 1.5);
    } else {
      return;
    }
    this.jumpBuffer = 0;
    player.squashY = -1.5;
  }

  private standOn(top: number): void {
    this.body.y = top - this.body.h;
    this.body.vy = 0;
    this.body.onGround = true;
  }

  private standOnCrumbles(previousBottom: number, dropping: boolean): void {
    for (const crumble of this.map.crumbles) {
      const x = crumble.tx * TILE;
      const y = crumble.ty * TILE;
      if (crumble.state === 'shaking' && --crumble.timer <= 0) {
        crumble.state = 'gone';
        crumble.timer = 160;
        this.hooks.sound('crumble');
        this.effects.burst(x + 8, y + 4, PAL.cream, 7, 1.4);
      } else if (crumble.state === 'gone' && --crumble.timer <= 0) {
        crumble.state = 'solid';
      }
      const landing =
        crumble.state !== 'gone' &&
        this.body.vy >= 0 &&
        !dropping &&
        previousBottom <= y + 1 &&
        overlaps(this.body, { x, y, w: TILE, h: 7 });
      if (landing) {
        this.standOn(y);
        if (crumble.state === 'solid') {
          crumble.state = 'shaking';
          crumble.timer = 26;
        }
      }
    }
  }

  private rideMovers(previousBottom: number, dropping: boolean): void {
    for (const mover of this.map.movers) {
      const landing =
        this.body.vy >= 0 &&
        !dropping &&
        previousBottom <= mover.y + 2 &&
        overlaps(this.body, mover);
      if (landing) {
        this.standOn(mover.y);
        this.body.x += mover.vx;
      }
    }
  }

  useBouncers(): void {
    const player = this.body;
    for (const cap of this.map.bouncers) {
      if (cap.squish > 0) {
        cap.squish--;
      }
      const top = { x: cap.tx * TILE + 1, y: cap.ty * TILE + 2, w: 14, h: 12 };
      if (player.vy >= -0.5 && overlaps(player, top)) {
        player.vy = -8.4;
        player.onGround = false;
        player.jumpsLeft = 2;
        player.dashCooldown = 0;
        cap.squish = 10;
        this.hooks.sound('bounce');
        this.effects.burst(cap.tx * TILE + 8, cap.ty * TILE + 4, PAL.rose, 10, 2);
      }
    }
  }
}
