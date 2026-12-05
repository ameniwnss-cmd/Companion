import { Controls, IDLE, Input } from './controls';
import { LEVELS, LevelDef } from './levels';
import { parseLevel } from './level-map';
import { starsFor } from './scoring';
import { GameEvent, MAX_HEARTS, TILE } from './types';
import { World } from './world';

const RIGHT: Input = { ...IDLE, right: true };
const JUMP: Input = { ...IDLE, jumpHeld: true, jumpPressed: true };

function level(...rows: string[]): LevelDef {
  return { ...LEVELS[0], rows };
}

function start(...rows: string[]): { world: World; events: GameEvent[] } {
  const events: GameEvent[] = [];
  const world = new World(level(...rows), {
    emit: (event) => events.push(event),
    sound: () => undefined,
  });
  return { world, events };
}

function run(world: World, frames: number, input: Input = IDLE): void {
  for (let i = 0; i < frames; i++) {
    world.step(input);
  }
}

const FLOOR = ['', '', '', '.P', '############'];
const types = (events: GameEvent[]) => events.map((event) => event.type);

describe('World', () => {
  it('reads every level with a start, a door and a golden firefly', () => {
    for (const def of LEVELS) {
      const map = parseLevel(def);
      expect(map.spawn.x).toBeGreaterThan(0);
      expect(map.door.x).toBeGreaterThan(0);
      expect(map.golden).not.toBeNull();
    }
  });

  it('rests the hero on the ground', () => {
    const { world } = start(...FLOOR);

    run(world, 30);

    expect(world.player.onGround).toBe(true);
    expect(world.player.y + world.player.h).toBe(4 * TILE);
  });

  it('stays put on the ground without flickering into a fall', () => {
    const { world } = start(...FLOOR);
    run(world, 10);

    const seen = Array.from({ length: 20 }, () => {
      world.step(IDLE);
      return `${world.player.onGround} ${world.player.y}`;
    });

    expect(new Set(seen)).toEqual(new Set([`true ${4 * TILE - world.player.h}`]));
  });

  it('walks until a wall stops the hero', () => {
    const { world } = start('', '', '', '.P...#', '######');

    run(world, 90, RIGHT);

    expect(world.player.x + world.player.w).toBe(5 * TILE);
  });

  it('jumps, jumps once more in the air, and then no further', () => {
    const { world } = start(...FLOOR);
    run(world, 10);
    const ground = world.player.y;

    world.step(JUMP);
    expect(world.player.y).toBeLessThan(ground);
    run(world, 8, { ...IDLE, jumpHeld: true });
    world.step(JUMP);
    expect(world.player.jumpsLeft).toBe(0);
    const rising = world.player.vy;
    world.step(JUMP);
    expect(world.player.vy).toBeGreaterThan(rising);
  });

  it('jumps lower when the key is let go early', () => {
    const heights = [true, false].map((held) => {
      const { world } = start(...FLOOR);
      run(world, 10);
      world.step(JUMP);
      let highest = world.player.y;
      for (let i = 0; i < 40; i++) {
        world.step({ ...IDLE, jumpHeld: held });
        highest = Math.min(highest, world.player.y);
      }
      return highest;
    });

    expect(heights[0]).toBeLessThan(heights[1]);
  });

  it('drops through a plank only while holding down', () => {
    const { world } = start('', '.P', '===', '', '###');
    run(world, 20);
    expect(world.player.y + world.player.h).toBe(2 * TILE);

    run(world, 20, { ...IDLE, down: true });

    expect(world.player.y + world.player.h).toBe(4 * TILE);
  });

  it('takes a heart for a fall and returns the hero to the last checkpoint', () => {
    const { world, events } = start('', '', '', '.PC', '###......');
    run(world, 10);
    run(world, 25, RIGHT);

    run(world, 120);

    expect(types(events)).toContain('checkpoint');
    expect(types(events)).toContain('fell');
    expect(world.hearts).toBeLessThan(MAX_HEARTS);
    expect(world.player.x).toBeGreaterThan(2 * TILE);
  });

  it('takes a heart on spikes, once while the hero is still blinking', () => {
    const { world, events } = start('', '', '', '.P^', '####');

    run(world, 40, RIGHT);

    expect(types(events).filter((type) => type === 'hurt')).toHaveLength(1);
    expect(world.hearts).toBe(MAX_HEARTS - 1);
  });

  it('defeats a monster the hero lands on', () => {
    const { world, events } = start('', '.P', '', '.S', '###');
    world.map.monsters[0].vx = 0;

    run(world, 40);

    expect(types(events)).toContain('stomped');
    expect(world.map.monsters[0].alive).toBe(false);
    expect(world.hearts).toBe(MAX_HEARTS);
  });

  it('hurts the hero who walks into a monster', () => {
    const { world, events } = start('', '', '', '.P..S', '########');
    world.map.monsters[0].vx = 0;

    run(world, 60, RIGHT);

    expect(types(events)).toContain('hurt');
  });

  it('collects orbs and finishes at the door, a moment later', () => {
    const { world, events } = start('', '', '', '.Po.D', '######');

    for (let i = 0; i < 120 && !world.over; i++) {
      world.step(RIGHT);
    }
    expect(world.over).toBe(true);
    expect(types(events)).not.toContain('completed');
    run(world, 60);

    const done = events.find((event) => event.type === 'completed');
    expect(done?.result).toMatchObject({ orbs: 1, totalOrbs: 1, hits: 0, stars: 3 });
    expect(done?.result.score).toBeGreaterThan(0);
  });

  it('reports game over only for the run that was lost', () => {
    const lost = start('', '', '', '.P', '');
    for (let i = 0; i < 2000 && !lost.world.over; i++) {
      lost.world.step(IDLE);
    }
    const restarted = start('', '', '', '.P', '');

    run(restarted.world, 40);

    expect(types(lost.events)).not.toContain('over');
    expect(types(restarted.events)).not.toContain('over');
    run(lost.world, 40);
    expect(types(lost.events).filter((type) => type === 'over')).toHaveLength(1);
  });

  it('gives three stars only for every orb and no damage', () => {
    expect(starsFor(10, 10, 0)).toBe(3);
    expect(starsFor(10, 10, 1)).toBe(2);
    expect(starsFor(3, 10, 0)).toBe(1);
  });
});

describe('Controls', () => {
  it('reports a press once and a hold until released', () => {
    const controls = new Controls();
    controls.press('jump', 'Space');

    expect(controls.read()).toMatchObject({ jumpPressed: true, jumpHeld: true });
    expect(controls.read()).toMatchObject({ jumpPressed: false, jumpHeld: true });
    controls.release('Space');
    expect(controls.read().jumpHeld).toBe(false);
  });

  it('keeps moving while a second key for the same action is held', () => {
    const controls = new Controls();
    controls.press('left', 'KeyA');
    controls.press('left', 'ArrowLeft');

    controls.release('KeyA');

    expect(controls.read().left).toBe(true);
  });

  it('forgets everything held when asked to', () => {
    const controls = new Controls();
    controls.press('right', 'ArrowRight');

    controls.releaseAll();

    expect(controls.read()).toEqual(IDLE);
  });
});
