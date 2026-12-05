import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { COMPANION_URL, SOCKET_FACTORY } from '../session/companion-session';
import { FakePlayer, FakeSocket } from '../session/testing/fakes';
import { LevelTimePipe } from '../ui/level-time-pipe';
import { AudioPlayer } from '../voice/audio-player';
import { Recorder } from '../voice/recorder';
import { DueItem, DueWatch, SAFE_WAIT_MS } from './due-watch';
import { RunResult } from './game/types';
import { GameCanvas } from './game-canvas';
import { GameKeys, KeyPress } from './game-keys';
import { leaveRunGuard, unlockedLevelOnly } from './guards';
import { LevelPage } from './level-page';
import { PlayPage } from './play-page';
import { LevelState } from './play-store';

const API = environment.apiUrl;
const LEVELS_URL = `${API}/play/levels`;
const RESULT: RunResult = {
  orbs: 3,
  totalOrbs: 10,
  score: 800,
  timeMs: 41_300,
  stars: 1,
  hits: 2,
  golden: false,
  maxCombo: 2,
};

function levels(unlocked: number): LevelState[] {
  return [0, 4, 6, 8, 10].map((cost, index) => ({
    level: index + 1,
    cost,
    unlocked: index < unlocked,
    best_time_ms: null,
    best_stars: 0,
    best_score: 0,
    golden: false,
  }));
}

const DUE: DueItem = {
  kind: 'task',
  id: 't1',
  title: 'call mum',
  due_at: '2037-11-18T10:00:00Z',
  repeats: false,
  delay_left: 30,
  quiet: false,
};

const tick = () => new Promise((resolve) => setTimeout(resolve));

function answerQuests(http: HttpTestingController, balance: number): void {
  for (const list of ['tasks', 'reminders', 'weekly-plans']) {
    http.match(`${API}/${list}`).forEach((request) => request.flush([]));
  }
  http
    .match(`${API}/sparks`)
    .filter((request) => !request.cancelled)
    .forEach((request) => request.flush({ balance, earned_today: balance, daily_cap: 10 }));
}

let socket: FakeSocket;
let recorder: FakeRecorder;

class FakeRecorder {
  readonly recording = signal(false);
  ready: Promise<void> = Promise.resolve();
  stops = 0;

  async start(): Promise<void> {
    await this.ready;
    this.recording.set(true);
  }

  stop(): Promise<Blob | null> {
    const heard = this.recording() ? new Blob(['audio']) : null;
    this.recording.set(false);
    this.stops += 1;
    return Promise.resolve(heard);
  }

  level(): number {
    return 0;
  }
}

class QuietPlayer extends FakePlayer {
  readonly playing = signal(false);

  level(): number {
    return 0;
  }
}

function configure(): void {
  socket = new FakeSocket();
  recorder = new FakeRecorder();
  TestBed.configureTestingModule({
    providers: [
      { provide: COMPANION_URL, useValue: 'ws://companion' },
      { provide: SOCKET_FACTORY, useValue: socket.factory },
      { provide: Recorder, useValue: recorder },
      { provide: AudioPlayer, useValue: new QuietPlayer() },
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter(
        [
          { path: 'play', children: [] },
          {
            path: 'play/:level',
            canActivate: [unlockedLevelOnly],
            canDeactivate: [leaveRunGuard],
            component: LevelPage,
          },
        ],
        withComponentInputBinding(),
      ),
    ],
  });
}

describe('PlayPage', () => {
  let fixture: ComponentFixture<PlayPage>;
  let http: HttpTestingController;
  let page: HTMLElement;

  async function show(balance: number): Promise<void> {
    configure();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlayPage);
    page = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne(LEVELS_URL).flush(levels(1));
    answerQuests(http, balance);
    await tick();
    await fixture.whenStable();
  }

  const unlockButtons = () =>
    Array.from(page.querySelectorAll('app-level-card button')) as HTMLButtonElement[];

  it('offers to unlock only the next level, when it is affordable', async () => {
    await show(5);

    expect(unlockButtons().map((button) => button.disabled)).toEqual([false, true, true, true]);
    expect(page.textContent).toContain('Unlock level 2 first');
    expect(page.querySelectorAll('app-level-card a')).toHaveLength(1);
  });

  it('says how many Sparks are missing', async () => {
    await show(1);

    expect(unlockButtons()[0].disabled).toBe(true);
    expect(page.textContent).toContain('Finish quests for 3 more');
  });

  it('spends Sparks only after the choice is confirmed', async () => {
    await show(5);
    unlockButtons()[0].click();
    await fixture.whenStable();
    http.expectNone(`${LEVELS_URL}/2/unlock`);

    (page.querySelector('[data-action="confirm"]') as HTMLButtonElement).click();
    http.expectOne({ method: 'POST', url: `${LEVELS_URL}/2/unlock` }).flush(levels(2));
    await tick();
    TestBed.tick();
    answerQuests(http, 1);
    await fixture.whenStable();

    expect(page.querySelectorAll('app-level-card a')).toHaveLength(2);
  });
});

describe('LevelPage', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  afterEach(() => vi.restoreAllMocks());

  async function open(url: string): Promise<LevelPage | null> {
    configure();
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    const arriving = harness.navigateByUrl(url);
    await tick();
    http.expectOne(LEVELS_URL).flush(levels(1));
    await arriving;
    answerQuests(http, 0);
    await tick();
    harness.detectChanges();
    const found = harness.fixture.debugElement.query(By.directive(LevelPage));
    return found?.componentInstance ?? null;
  }

  const game = (): GameCanvas =>
    harness.fixture.debugElement.query(By.directive(GameCanvas)).componentInstance;
  const element = () => harness.fixture.nativeElement as HTMLElement;

  it('turns a visitor away from a locked level', async () => {
    const page = await open('/play/2');

    expect(page).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/play');
  });

  it('saves the result of a finished level', async () => {
    await open('/play/1');

    game().happened.emit({ type: 'completed', result: RESULT });
    harness.detectChanges();

    const request = http.expectOne(`${LEVELS_URL}/1/finish`);
    expect(request.request.body).toEqual({
      time_ms: 41_300,
      stars: 1,
      score: 800,
      golden: false,
    });
    request.flush({ ...levels(1)[0], best_time_ms: 41_300 });
    expect(element().querySelector('[data-testid="result"]')?.textContent).toContain('0:41.3');
    expect(element().textContent).toContain('Unlock the next level');
  });

  it('asks before leaving a run, and stays when the answer is no', async () => {
    const page = await open('/play/1');

    const leaving = TestBed.inject(Router).navigateByUrl('/play');
    await vi.waitFor(() => expect(page?.screen()).toBe('paused'));
    harness.detectChanges();
    (element().querySelector('[data-action="cancel"]') as HTMLButtonElement).click();

    expect(await leaving).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/play/1');
  });

  it('leaves without asking once the run is over', async () => {
    await open('/play/1');
    game().happened.emit({ type: 'over' });

    expect(await TestBed.inject(Router).navigateByUrl('/play')).toBe(true);
  });

  const talkKey = (type: 'keydown' | 'keyup') =>
    window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyT', cancelable: true }));

  it('stays quiet until T is held, then tells the companion about the run', async () => {
    await open('/play/1');
    game().happened.emit({ type: 'hurt', hearts: 4 });
    harness.detectChanges();
    expect(socket.sent).toEqual([{ type: 'play_state', playing: true }]);
    socket.sent.length = 0;

    talkKey('keydown');
    await tick();
    talkKey('keyup');
    await tick();

    expect(socket.sent[0]).toMatchObject({
      type: 'game_context',
      level: 1,
      screen: 'playing',
      recent: ['hurt'],
    });
    expect(socket.sent[1]).toBeInstanceOf(Blob);
  });

  it('lets go of the microphone when T is released before it was ready', async () => {
    await open('/play/1');
    let ready: () => void = () => undefined;
    recorder.ready = new Promise((resolve) => (ready = resolve));

    socket.sent.length = 0;

    talkKey('keydown');
    talkKey('keyup');
    ready();
    await tick();

    expect(recorder.recording()).toBe(false);
    expect(socket.sent).toEqual([]);
  });

  it('shows what the companion answers, and the action to confirm', async () => {
    await open('/play/1');

    socket.emit({ type: 'user_transcript', text: 'Remind me to stretch' });
    socket.emit({
      type: 'pending_action',
      id: 'a1',
      items: [{ kind: 'reminder', summary: 'stretch at 9' }],
    });
    harness.detectChanges();

    expect(element().querySelector('[data-testid="caption-you"]')?.textContent).toContain(
      'Remind me to stretch',
    );
    expect(element().querySelector('[data-testid="pending-action"]')).not.toBeNull();
  });

  async function somethingIsDue(item: Partial<DueItem> = {}): Promise<void> {
    http
      .expectOne((request) => request.url === `${API}/play/due`)
      .flush({ items: [{ ...DUE, ...item }] });
    await tick();
    harness.detectChanges();
  }

  const button = (label: string) =>
    Array.from(element().querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === label,
    );

  it('waits for a safe moment before interrupting, then pauses and says why', async () => {
    const page = await open('/play/1');
    await somethingIsDue();
    expect(page?.screen()).toBe('playing');
    expect(element().querySelector('app-due-card')).toBeNull();

    game().happened.emit({ type: 'checkpoint' });
    harness.detectChanges();
    await tick();
    harness.detectChanges();

    expect(page?.screen()).toBe('paused');
    expect(element().querySelector('app-due-card')?.textContent).toContain('call mum');
    expect(socket.sent).toContainEqual({ type: 'announce_due', kind: 'task', id: 't1' });
  });

  it('delays within what is left, and keeps the run paused', async () => {
    const page = await open('/play/1');
    page?.pause();
    harness.detectChanges();
    await somethingIsDue({ delay_left: 10 });
    expect(button('15 min')).toBeUndefined();

    button('10 min')?.click();
    const request = http.expectOne(`${API}/play/due/task/t1`);
    expect(request.request.body).toEqual({ answer: 'delay', minutes: 10 });
    request.flush(null);
    await tick();
    harness.detectChanges();

    expect(element().querySelector('app-due-card')).toBeNull();
    expect(element().textContent).toContain("I'll ask again in 10 minutes.");
  });

  it('pauses at once when the delay is used up, and asks for another day', async () => {
    const page = await open('/play/1');
    await somethingIsDue({ delay_left: 0 });
    await tick();
    harness.detectChanges();
    expect(page?.screen()).toBe('paused');
    expect(element().textContent).toContain('No delay left');
    expect(button('Tomorrow')).toBeUndefined();

    const day = element().querySelector('#due-day') as HTMLInputElement;
    day.value = '2000-01-01';
    day.dispatchEvent(new Event('input'));
    button('Move it')?.click();
    harness.detectChanges();
    expect(element().textContent).toContain('Pick a day after today.');

    day.value = '2999-01-01';
    day.dispatchEvent(new Event('input'));
    button('Move it')?.click();

    expect(http.expectOne(`${API}/play/due/task/t1`).request.body).toEqual({
      answer: 'reschedule',
      day: '2999-01-01',
    });
  });

  it('tells the backend when the game is left', async () => {
    await open('/play/1');
    game().happened.emit({ type: 'over' });

    await TestBed.inject(Router).navigateByUrl('/play');
    harness.detectChanges();

    expect(socket.sent.at(-1)).toEqual({ type: 'play_state', playing: false });
  });

  it('pauses when the window loses focus', async () => {
    const page = await open('/play/1');

    window.dispatchEvent(new Event('blur'));

    expect(page?.screen()).toBe('paused');
  });
});

@Component({
  imports: [GameKeys],
  template: `
    <div
      [appGameKeys]="active()"
      (keyPressed)="pressed.push($event)"
      (keyReleased)="released.push($event)"
    ></div>
  `,
})
class KeysHost {
  readonly active = signal(true);
  readonly pressed: KeyPress[] = [];
  readonly released: string[] = [];
}

describe('GameKeys', () => {
  function send(type: 'keydown' | 'keyup', code: string, repeat = false): KeyboardEvent {
    const event = new KeyboardEvent(type, { code, repeat, cancelable: true });
    window.dispatchEvent(event);
    return event;
  }

  it('turns keys into actions and keeps Space from scrolling the page', async () => {
    const fixture = TestBed.createComponent(KeysHost);
    await fixture.whenStable();

    const space = send('keydown', 'Space');
    send('keydown', 'Space', true);
    send('keyup', 'Space');

    expect(fixture.componentInstance.pressed).toEqual([{ action: 'jump', source: 'Space' }]);
    expect(fixture.componentInstance.released).toEqual(['Space']);
    expect(space.defaultPrevented).toBe(true);
  });

  it('leaves Space to the menus while no run is going, but still hears releases', async () => {
    const fixture = TestBed.createComponent(KeysHost);
    fixture.componentInstance.active.set(false);
    await fixture.whenStable();

    const space = send('keydown', 'Space');
    send('keyup', 'ArrowLeft');

    expect(space.defaultPrevented).toBe(false);
    expect(fixture.componentInstance.pressed).toEqual([]);
    expect(fixture.componentInstance.released).toEqual(['ArrowLeft']);
  });
});

describe('DueWatch', () => {
  afterEach(() => vi.useRealTimers());

  it('stops waiting for a safe moment after two minutes', async () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [DueWatch, provideHttpClient(), provideHttpClientTesting()],
    });
    const watch = TestBed.inject(DueWatch);
    TestBed.inject(HttpTestingController)
      .expectOne((request) => request.url === `${API}/play/due`)
      .flush({ items: [DUE] });
    await vi.advanceTimersByTimeAsync(SAFE_WAIT_MS - 1);
    expect(watch.current()).toBeNull();

    await vi.advanceTimersByTimeAsync(1);

    expect(watch.current()).toEqual(DUE);
  });
});

describe('LevelTimePipe', () => {
  it('formats a level time, and a missing one', () => {
    const pipe = new LevelTimePipe();

    expect(pipe.transform(41_349)).toBe('0:41.3');
    expect(pipe.transform(125_000)).toBe('2:05.0');
    expect(pipe.transform(null)).toBe('—');
  });
});
