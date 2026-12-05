import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RoomScene } from '../scene/room-scene';
import { COMPANION_URL } from '../session/companion-session';
import { Card } from '../ui/card';
import { Room } from './room';

@Component({
  selector: 'app-talk-page',
  imports: [RoomScene, Card, Room],
  template: `
    <app-room-scene />
    <main class="relative z-1 grid min-h-[calc(100dvh-5rem)] grid-cols-[minmax(0,1fr)]">
      @if (configured) {
        <h1 class="sr-only">My room</h1>
        <app-room />
      } @else {
        <section app-card class="m-4 grid max-w-md gap-2 place-self-center p-6 text-center">
          <h1 class="font-display text-2xl">Companion</h1>
          <p>
            This build has no companion server configured. Run the app locally to talk to your
            companion.
          </p>
        </section>
      }
    </main>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TalkPage {
  protected readonly configured = inject(COMPANION_URL) !== '';
}
