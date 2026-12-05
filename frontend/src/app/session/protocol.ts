export type Mode = 'normal' | 'supportive' | 'crisis';
export type ActionKind =
  'task' | 'reminder' | 'weekly_plan' | 'complete_task' | 'cancel_reminder' | 'move_reminder';
export type ActionStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired' | 'undone';

export interface UserMessageEvent {
  type: 'user_message';
  text: string;
}

export interface ResolveActionEvent {
  type: 'resolve_action';
  id: string;
  confirm: boolean;
}

export interface UndoActionEvent {
  type: 'undo_action';
  id: string;
}

export type GameMoment = 'stomped' | 'hurt' | 'fell' | 'checkpoint' | 'golden' | 'combo' | 'fever';

export interface GameContextEvent {
  type: 'game_context';
  level: number;
  screen: 'playing' | 'paused' | 'over' | 'complete';
  hearts: number;
  orbs: number;
  total_orbs: number;
  seconds: number;
  recent: GameMoment[];
}

export type DueKind = 'task' | 'reminder';

export interface PlayStateEvent {
  type: 'play_state';
  playing: boolean;
}

export interface AnnounceDueEvent {
  type: 'announce_due';
  kind: DueKind;
  id: string;
}

export interface StatusEvent {
  type: 'status';
  state: 'idle' | 'thinking' | 'speaking';
}

export interface UserTranscriptEvent {
  type: 'user_transcript';
  text: string;
}

export interface AssistantMessageEvent {
  type: 'assistant_message';
  text: string;
  mode: Mode;
  teasing_allowed: boolean;
}

export interface PendingItem {
  kind: ActionKind;
  summary: string;
}

export interface PendingActionEvent {
  type: 'pending_action';
  id: string;
  items: PendingItem[];
}

export interface ActionResolvedEvent {
  type: 'action_resolved';
  id: string;
  status: ActionStatus;
}

export interface ReminderDueEvent {
  type: 'reminder_due';
  id: string;
  title: string;
  text: string;
  quiet: boolean;
}

export interface ErrorEvent {
  type: 'error';
  detail: string;
}

export interface AudioFrame {
  type: 'audio';
  data: ArrayBuffer;
}

export type ServerEvent =
  | StatusEvent
  | UserTranscriptEvent
  | AssistantMessageEvent
  | PendingActionEvent
  | ActionResolvedEvent
  | ReminderDueEvent
  | ErrorEvent;
export type ClientEvent =
  | UserMessageEvent
  | ResolveActionEvent
  | UndoActionEvent
  | GameContextEvent
  | PlayStateEvent
  | AnnounceDueEvent;
export type Incoming = ServerEvent | AudioFrame;
export type Outgoing = ClientEvent | Blob;
