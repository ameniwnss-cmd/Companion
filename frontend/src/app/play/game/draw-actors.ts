import { px } from './draw-pixel';
import { PAL } from './palette';
import { Monster, Player } from './types';

export function drawHeart(c: CanvasRenderingContext2D, x: number, y: number) {
  px(c, x + 1, y, 2, 1, PAL.red);
  px(c, x + 5, y, 2, 1, PAL.red);
  px(c, x, y + 1, 8, 3, PAL.red);
  px(c, x + 1, y + 4, 6, 1, PAL.red);
  px(c, x + 2, y + 5, 4, 1, PAL.red);
  px(c, x + 3, y + 6, 2, 1, PAL.red);
  px(c, x + 1, y + 1, 1, 1, '#ffccd5');
}

export function drawMonster(c: CanvasRenderingContext2D, m: Monster, frame: number) {
  if (!m.alive) {
    if (m.squash < 18) px(c, m.x, m.y + m.h - 3, m.w, 3, PAL.ink);
    return;
  }
  const x = Math.round(m.x),
    y = Math.round(m.y);
  if (m.kind === 'slime' || m.kind === 'ember') {
    const ember = m.kind === 'ember';
    const wob = Math.round(Math.sin(frame / (ember ? 4 : 8) + m.phase));
    const body = ember ? PAL.ember : PAL.slime;
    const dark = ember ? PAL.emberD : PAL.slimeD;
    px(c, x + 1, y + 2 - wob, 10, 8 + wob, body);
    px(c, x, y + 5, 12, 5, body);
    px(c, x, y + 9, 12, 1, dark);
    if (ember) {
      px(c, x + 4, y - wob, 2, 2, PAL.gold);
      px(c, x + 7, y + 1 - wob, 2, 2, PAL.goldL);
    } else {
      px(c, x + 2, y + 3 - wob, 2, 1, PAL.cream);
    }
    const ex = m.vx > 0 ? 6 : 3;
    px(c, x + ex, y + 5, 1, 2, PAL.ink);
    px(c, x + ex + 3, y + 5, 1, 2, PAL.ink);
  } else if (m.kind === 'bat') {
    const flap = Math.floor(frame / 6 + m.phase) % 2 === 0 ? -2 : 2;
    px(c, x - 2, y + 3 + flap, 4, 3, PAL.batD);
    px(c, x + 10, y + 3 + flap, 4, 3, PAL.batD);
    px(c, x + 2, y + 2, 8, 7, PAL.bat);
    px(c, x + 2, y, 2, 2, PAL.bat);
    px(c, x + 8, y, 2, 2, PAL.bat);
    px(c, x + 4, y + 4, 1, 2, PAL.gold);
    px(c, x + 7, y + 4, 1, 2, PAL.gold);
  } else if (m.kind === 'hopper') {
    const stretch = m.vy < -0.5 ? -1 : 0;
    px(c, x + 3, y + 6, 6, 5, PAL.cream);
    px(c, x + 1, y + 1 + stretch, 10, 6, PAL.hopper);
    px(c, x + 3, y + stretch, 6, 2, PAL.hopper);
    px(c, x + 2, y + 2 + stretch, 2, 2, PAL.cream);
    px(c, x + 8, y + 3 + stretch, 2, 1, PAL.cream);
    px(c, x + 4, y + 7, 1, 2, PAL.ink);
    px(c, x + 7, y + 7, 1, 2, PAL.ink);
  } else {
    const warn = !m.armored && m.timer > 85 && Math.floor(frame / 4) % 2 === 0;
    px(c, x, y + 3, 12, 6, warn ? PAL.rose : PAL.beetle);
    px(c, x + 1, y + 2, 10, 2, m.armored ? PAL.roseD : PAL.beetleD);
    px(c, x + 1, y + 9, 3, 1, PAL.ink);
    px(c, x + 8, y + 9, 3, 1, PAL.ink);
    if (m.armored) {
      px(c, x + 2, y - 1, 2, 3, PAL.spike);
      px(c, x + 5, y - 2, 2, 4, PAL.spike);
      px(c, x + 8, y - 1, 2, 3, PAL.spike);
    } else {
      const ex = m.vx > 0 ? 8 : 2;
      px(c, x + ex, y + 5, 2, 2, PAL.goldL);
    }
  }
}

export function drawPlayer(c: CanvasRenderingContext2D, p: Player, frame: number, fever: boolean) {
  if (p.invulnerable > 0 && Math.floor(p.invulnerable / 4) % 2 === 0) return;
  const x = Math.round(p.x),
    y = Math.round(p.y) + Math.round(p.squashY);
  const f = p.facing;
  const step = p.onGround && Math.abs(p.vx) > 0.3 ? Math.round(Math.sin(p.step * 2)) : 0;

  if (fever) {
    c.fillStyle = 'rgba(255, 212, 71, 0.25)';
    c.beginPath();
    c.arc(x + 5, y + 7, 10, 0, Math.PI * 2);
    c.fill();
  }
  const wave = Math.round(Math.sin(frame / 6)) * (Math.abs(p.vx) > 0.4 ? 1 : 0);
  px(c, x + (f > 0 ? -3 : 10), y + 8 + wave, 3, 2, PAL.rose);
  px(c, x + (f > 0 ? -5 : 12), y + 9 - wave, 2, 2, PAL.roseD);

  px(c, x - 1, y, 12, 7, '#1e2752');
  px(c, x, y - 1, 10, 2, '#324385');
  px(c, x + (f > 0 ? 1 : 7), y - 2, 3, 2, '#324385');
  px(c, x + 1, y + 3, 8, 5, PAL.cream);
  const ex = f > 0 ? 4 : 2;
  px(c, x + ex, y + 4, 1, 2, PAL.ink);
  px(c, x + ex + 3, y + 4, 1, 2, PAL.ink);
  px(c, x + (f > 0 ? 2 : 7), y + 6, 1, 1, PAL.blush);
  px(c, x + 1, y + 8, 8, 4, PAL.amber);
  px(c, x + 1, y + 8, 8, 1, PAL.amberL);
  px(c, x + 2, y + 8, 6, 1, PAL.rose);
  if (!p.onGround) {
    px(c, x + 1, y + 12, 2, 2, PAL.ink);
    px(c, x + 7, y + 11, 2, 2, PAL.ink);
  } else {
    px(c, x + 2, y + 12 - (step > 0 ? 1 : 0), 2, 2, PAL.ink);
    px(c, x + 6, y + 12 - (step < 0 ? 1 : 0), 2, 2, PAL.ink);
  }
}
