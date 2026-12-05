import { ActionKind, PendingItem } from '../session/protocol';

interface Words {
  label: string;
  confirm: string;
  done: string;
}

const NEW: Pick<Words, 'confirm' | 'done'> = { confirm: 'Save', done: 'Saved' };

export const ACTION_WORDS: Record<ActionKind, Words> = {
  task: { label: 'New quest', ...NEW },
  reminder: { label: 'New reminder', ...NEW },
  weekly_plan: { label: 'New weekly plan', ...NEW },
  complete_task: { label: 'Quest done', confirm: 'Tick off', done: 'Ticked off' },
  cancel_reminder: { label: 'Remove reminder', confirm: 'Remove', done: 'Removed' },
  move_reminder: { label: 'Move reminder', confirm: 'Move', done: 'Moved' },
};

const MIXED_CHANGES: Pick<Words, 'confirm' | 'done'> = { confirm: 'Confirm', done: 'Done' };

function shared(items: readonly PendingItem[]): Pick<Words, 'confirm' | 'done'> {
  const words = items.map((item) => ACTION_WORDS[item.kind]);
  if (words.every((word) => word.confirm === words[0].confirm)) {
    return words[0];
  }
  return MIXED_CHANGES;
}

export function batchTitle(items: readonly PendingItem[]): string {
  if (items.length === 1) {
    return ACTION_WORDS[items[0].kind].label;
  }
  if (items.every((item) => item.kind === 'complete_task')) {
    return `${items.length} quests done`;
  }
  const allNew = items.every((item) => ACTION_WORDS[item.kind].confirm === NEW.confirm);
  return `${items.length} ${allNew ? 'new things' : 'changes'}`;
}

export function confirmWords(items: readonly PendingItem[]): string {
  const verb = shared(items).confirm;
  return items.length === 1 ? verb : `${verb} all`;
}

export function doneWords(items: readonly PendingItem[]): string {
  const done = shared(items).done;
  return items.length === 1 ? done : `${done} all ${items.length}`;
}
