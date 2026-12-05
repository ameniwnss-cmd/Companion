import { Point } from './types';

export interface Particle extends Point {
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

export interface Afterimage extends Point {
  life: number;
}

export interface Popup extends Point {
  text: string;
  color: string;
  life: number;
}

export interface Firefly extends Point {
  phase: number;
  depth: number;
}

const PARTICLE_LIFE = 28;

export class Effects {
  particles: Particle[] = [];
  afterimages: Afterimage[] = [];
  popups: Popup[] = [];
  shake = 0;
  readonly fireflies: readonly Firefly[] = Array.from({ length: 44 }, () => ({
    x: Math.random() * 2000,
    y: 12 + Math.random() * 148,
    phase: Math.random() * 6.28,
    depth: 0.25 + Math.random() * 0.6,
  }));

  burst(x: number, y: number, color: string, count = 10, speed = 2.1): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const force = Math.random() * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * force,
        vy: Math.sin(angle) * force - 0.5,
        life: PARTICLE_LIFE,
        max: PARTICLE_LIFE,
        color,
        size: Math.random() < 0.5 ? 1 : 2,
      });
    }
  }

  popup(x: number, y: number, text: string, color: string, life: number): void {
    this.popups.push({ x, y, text, color, life });
  }

  update(): void {
    if (this.shake > 0) {
      this.shake--;
    }
    for (const particle of this.particles) {
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += 0.08;
      particle.life--;
    }
    for (const image of this.afterimages) {
      image.life--;
    }
    for (const popup of this.popups) {
      popup.y -= 0.42;
      popup.life--;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    this.afterimages = this.afterimages.filter((a) => a.life > 0);
    this.popups = this.popups.filter((p) => p.life > 0);
  }
}
