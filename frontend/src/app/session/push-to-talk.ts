import { DestroyRef, Injectable, inject } from '@angular/core';
import { AudioPlayer } from '../voice/audio-player';
import { Recorder } from '../voice/recorder';
import { CompanionSession } from './companion-session';
import { GameContextEvent } from './protocol';

export const MICROPHONE_BLOCKED =
  'Microphone access was blocked. Allow it in the browser to talk to your companion.';

@Injectable()
export class PushToTalk {
  private readonly session = inject(CompanionSession);
  private readonly recorder = inject(Recorder);
  private readonly player = inject(AudioPlayer);
  private held = false;
  private starting = false;

  readonly recording = this.recorder.recording;

  constructor() {
    inject(DestroyRef).onDestroy(() => void this.cancel());
  }

  async start(): Promise<void> {
    this.held = true;
    if (this.starting || !this.session.canSend() || this.recorder.recording()) {
      return;
    }
    this.starting = true;
    this.player.stop();
    try {
      await this.recorder.start();
    } catch {
      this.session.reportProblem(MICROPHONE_BLOCKED);
    } finally {
      this.starting = false;
    }
    if (!this.held) {
      await this.recorder.stop();
    }
  }

  async stop(game?: GameContextEvent): Promise<void> {
    this.held = false;
    const recording = await this.recorder.stop();
    if (recording) {
      this.session.sendRecording(recording, game);
    }
  }

  private async cancel(): Promise<void> {
    this.held = false;
    await this.recorder.stop();
  }
}
