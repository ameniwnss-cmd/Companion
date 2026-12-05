import { SoundCue } from './types';

interface Note {
  from: number;
  seconds: number;
  type: OscillatorType;
  to?: number;
  volume: number;
  delay?: number;
}

function note(
  from: number,
  seconds: number,
  type: OscillatorType,
  to: number,
  volume: number,
  delay = 0,
): Note {
  return { from, seconds, type, to, volume, delay };
}

function arpeggio(frequencies: number[], gap: number, seconds: number, volume: number): Note[] {
  return frequencies.map((from, i) => note(from, seconds, 'triangle', from, volume, i * gap));
}

function notesFor(cue: SoundCue, combo: number): Note[] {
  const orb = 780 + Math.min(combo, 10) * 75;
  const stomp = 190 + Math.min(combo, 8) * 30;
  switch (cue) {
    case 'jump':
      return [note(310, 0.11, 'square', 620, 0.05)];
    case 'flutter':
      return [note(480, 0.12, 'triangle', 860, 0.06)];
    case 'dash':
      return [note(240, 0.09, 'sawtooth', 740, 0.045)];
    case 'bounce':
      return [note(220, 0.18, 'triangle', 760, 0.075)];
    case 'crumble':
      return [note(140, 0.12, 'sawtooth', 65, 0.045)];
    case 'clink':
      return [note(920, 0.08, 'square', 1280, 0.05)];
    case 'orb':
      return [note(orb, 0.09, 'triangle', orb * 1.45, 0.055)];
    case 'golden':
      return arpeggio([784, 988, 1175, 1568], 0.055, 0.14, 0.065);
    case 'stomp':
      return [
        note(stomp, 0.13, 'square', 75, 0.075),
        note(stomp * 2.1, 0.07, 'triangle', stomp * 2.6, 0.045, 0.035),
      ];
    case 'hurt':
      return [note(180, 0.28, 'sawtooth', 55, 0.07)];
    case 'heart':
      return [
        note(660, 0.09, 'triangle', 720, 0.06),
        note(990, 0.15, 'triangle', 1100, 0.06, 0.085),
      ];
    case 'checkpoint':
      return arpeggio([523, 659, 784], 0.065, 0.11, 0.055);
    case 'win':
      return arpeggio([523, 659, 784, 1046, 1318], 0.095, 0.17, 0.06);
  }
}

export class Sfx {
  muted = false;
  private context: AudioContext | null = null;

  play(cue: SoundCue, combo = 0): void {
    if (this.muted || typeof AudioContext === 'undefined') {
      return;
    }
    const context = (this.context ??= new AudioContext());
    if (context.state === 'suspended') {
      void context.resume();
    }
    for (const { from, to, seconds, type, volume, delay = 0 } of notesFor(cue, combo)) {
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(from, start);
      if (to) {
        oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
      }
      gain.gain.setValueAtTime(volume, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + seconds);
    }
  }

  close(): void {
    void this.context?.close();
    this.context = null;
  }
}
