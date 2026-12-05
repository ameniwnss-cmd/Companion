import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'levelTime' })
export class LevelTimePipe implements PipeTransform {
  transform(milliseconds: number | null): string {
    if (milliseconds === null) {
      return '—';
    }
    const tenths = Math.floor(milliseconds / 100);
    const minutes = Math.floor(tenths / 600);
    const seconds = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
    return `${minutes}:${seconds}`;
  }
}
