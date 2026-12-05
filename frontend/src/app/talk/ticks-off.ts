import { PendingItem } from '../session/protocol';

export function ticksOff(items: readonly PendingItem[]): boolean {
  return items.every((item) => item.kind === 'complete_task');
}
