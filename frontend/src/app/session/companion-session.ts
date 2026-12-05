import { DestroyRef, Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { webSocket, WebSocketSubject } from 'rxjs/webSocket';
import { LEAVE } from '../auth/auth.service';
import { environment } from '../../environments/environment';
import { AudioPlayer } from '../voice/audio-player';
import {
  ActionStatus,
  DueKind,
  GameContextEvent,
  Incoming,
  Mode,
  Outgoing,
  PendingItem,
  ServerEvent,
  StatusEvent,
} from './protocol';

export type ChatEntry =
  | { id: number; from: 'user'; text: string; spoken: boolean }
  | { id: number; from: 'companion'; text: string; mode: Mode; teasingAllowed: boolean }
  | {
      id: number;
      from: 'action';
      actionId: string;
      items: readonly PendingItem[];
      status: ActionStatus;
    }
  | { id: number; from: 'reminder'; text: string; quiet: boolean }
  | { id: number; from: 'system'; text: string };

type NewEntry = ChatEntry extends infer E ? (E extends ChatEntry ? Omit<E, 'id'> : never) : never;

export type ConnectionState = 'connecting' | 'closed' | StatusEvent['state'];

export interface SocketHooks {
  opened(): void;
  closed(code: number): void;
}

export type SocketFactory = (
  url: string,
  hooks: SocketHooks,
) => WebSocketSubject<Incoming | Outgoing>;

export const SIGNED_OUT = 4401;
export const CONNECTION_LOST = 'Connection lost. Reconnecting…';
const FIRST_RETRY_MS = 1000;
const LONGEST_RETRY_MS = 10_000;

export const SOCKET_FACTORY = new InjectionToken<SocketFactory>('SOCKET_FACTORY', {
  providedIn: 'root',
  factory: () => (url, hooks) =>
    webSocket<Incoming | Outgoing>({
      url,
      openObserver: { next: () => hooks.opened() },
      closeObserver: { next: (event) => hooks.closed(event.code) },
      binaryType: 'arraybuffer',
      serializer: (value) => (value instanceof Blob ? value : JSON.stringify(value)),
      deserializer: (event: MessageEvent<string | ArrayBuffer>) =>
        typeof event.data === 'string'
          ? (JSON.parse(event.data) as ServerEvent)
          : { type: 'audio', data: event.data },
    }),
});

export const COMPANION_URL = new InjectionToken<string>('COMPANION_URL', {
  providedIn: 'root',
  factory: () => environment.companionUrl,
});

export function sessionUrl(base: string, timeZone: string): string {
  return `${base}?tz=${encodeURIComponent(timeZone)}&speak=true`;
}

@Injectable({ providedIn: 'root' })
export class CompanionSession {
  private readonly base = inject(COMPANION_URL);
  private readonly leave = inject(LEAVE);
  private readonly socket = this.base
    ? inject(SOCKET_FACTORY)(
        sessionUrl(this.base, Intl.DateTimeFormat().resolvedOptions().timeZone),
        { opened: () => this.reconnected(), closed: (code) => this.closedWith(code) },
      )
    : null;
  private subscription: Subscription | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = FIRST_RETRY_MS;
  private signedOut = false;
  private playing = false;
  private readonly player = inject(AudioPlayer);
  private nextId = 0;

  private readonly _entries = signal<readonly ChatEntry[]>([]);
  private readonly _state = signal<ConnectionState>('connecting');
  private readonly _plansVersion = signal(0);

  readonly entries = this._entries.asReadonly();
  readonly state = this._state.asReadonly();
  readonly plansVersion = this._plansVersion.asReadonly();
  readonly canSend = computed(() => this._state() === 'idle' || this._state() === 'connecting');
  readonly lastHeard = computed(() => this.latest('user'));
  readonly lastSaid = computed(() => this.latest('companion'));
  readonly pendingAction = computed(() => {
    const action = this.latest('action');
    return action?.status === 'pending' ? action : null;
  });
  readonly lastSaved = computed(() => {
    const action = this.latest('action');
    return action?.status === 'confirmed' ? action : null;
  });
  readonly lastReminder = computed(() => this.latest('reminder'));
  readonly lastProblem = computed(() => this.latest('system'));

  constructor() {
    if (!this.socket) {
      this._state.set('closed');
      return;
    }
    this.connect();
    inject(DestroyRef).onDestroy(() => {
      if (this.retry !== null) {
        clearTimeout(this.retry);
      }
      this.subscription?.unsubscribe();
      this.player.stop();
    });
  }

  send(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || !this.canSend()) {
      return;
    }
    this.player.stop();
    this.add({ from: 'user', text: trimmed, spoken: false });
    this.socket?.next({ type: 'user_message', text: trimmed });
  }

  sendRecording(recording: Blob, game?: GameContextEvent): void {
    if (!this.canSend()) {
      return;
    }
    this.player.stop();
    if (game) {
      this.socket?.next(game);
    }
    this.socket?.next(recording);
  }

  resolve(actionId: string, confirm: boolean): void {
    if (!this.canSend()) {
      return;
    }
    this.socket?.next({ type: 'resolve_action', id: actionId, confirm });
  }

  undo(actionId: string): void {
    if (!this.canSend()) {
      return;
    }
    this.socket?.next({ type: 'undo_action', id: actionId });
  }

  setPlaying(playing: boolean): void {
    this.playing = playing;
    this.socket?.next({ type: 'play_state', playing });
  }

  announceDue(kind: DueKind, id: string): void {
    this.socket?.next({ type: 'announce_due', kind, id });
  }

  reportProblem(text: string): void {
    this.add({ from: 'system', text });
  }

  private handle(event: Incoming): void {
    switch (event.type) {
      case 'audio':
        void this.player.play(event.data);
        break;
      case 'status':
        this._state.set(event.state);
        break;
      case 'user_transcript':
        this.add({ from: 'user', text: event.text, spoken: true });
        break;
      case 'assistant_message':
        this.add({
          from: 'companion',
          text: event.text,
          mode: event.mode,
          teasingAllowed: event.teasing_allowed,
        });
        break;
      case 'pending_action':
        this.add({
          from: 'action',
          actionId: event.id,
          items: event.items,
          status: 'pending',
        });
        break;
      case 'action_resolved':
        this._entries.update((entries) =>
          entries.map((entry) =>
            entry.from === 'action' && entry.actionId === event.id
              ? { ...entry, status: event.status }
              : entry,
          ),
        );
        if (event.status === 'confirmed' || event.status === 'undone') {
          this._plansVersion.update((version) => version + 1);
        }
        break;
      case 'reminder_due':
        this.add({ from: 'reminder', text: event.text, quiet: event.quiet });
        this._plansVersion.update((version) => version + 1);
        break;
      case 'error':
        this.add({ from: 'system', text: event.detail });
        break;
    }
  }

  private latest<K extends ChatEntry['from']>(from: K): Extract<ChatEntry, { from: K }> | null {
    const entries = this._entries();
    for (let i = entries.length - 1; i >= 0; i--) {
      const entry = entries[i];
      if (entry.from === from) {
        return entry as Extract<ChatEntry, { from: K }>;
      }
    }
    return null;
  }

  private connect(): void {
    this.retry = null;
    this.subscription =
      this.socket?.subscribe({
        next: (event) => this.handle(event as Incoming),
        error: () => this.lost(),
        complete: () => this.lost(),
      }) ?? null;
  }

  private lost(): void {
    if (this.signedOut || this.retry !== null) {
      return;
    }
    if (this._state() !== 'closed') {
      this._state.set('closed');
      this.add({ from: 'system', text: CONNECTION_LOST });
    }
    this.retry = setTimeout(() => this.connect(), this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, LONGEST_RETRY_MS);
  }

  private reconnected(): void {
    this.retryDelay = FIRST_RETRY_MS;
    if (this._state() === 'closed') {
      if (this.playing) {
        this.setPlaying(true);
      }
      this._state.set('idle');
      this._entries.update((entries) =>
        entries.filter((entry) => entry.from !== 'system' || entry.text !== CONNECTION_LOST),
      );
    }
  }

  private closedWith(code: number): void {
    if (code === SIGNED_OUT) {
      this.signedOut = true;
      this._state.set('closed');
      this.leave();
    }
  }

  private add(entry: NewEntry): void {
    const withId: ChatEntry = { ...entry, id: this.nextId++ };
    this._entries.update((entries) => [...entries, withId]);
  }
}
