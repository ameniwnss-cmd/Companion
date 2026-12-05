import { effect } from '@angular/core';
import { OrbState } from '../orb/orb';
import { CompanionSession } from './companion-session';

export function voiceState(
  session: CompanionSession,
  listening: boolean,
  playing: boolean,
): OrbState {
  const state = session.state();
  if (state === 'closed') {
    return 'offline';
  }
  if (listening) {
    return 'listening';
  }
  if (playing || state === 'speaking') {
    return 'speaking';
  }
  return state === 'thinking' ? 'thinking' : 'idle';
}

export function whenPlansChange(session: CompanionSession, changed: () => void): void {
  let seen = session.plansVersion();
  effect(() => {
    const version = session.plansVersion();
    if (version > seen) {
      seen = version;
      changed();
    }
  });
}
