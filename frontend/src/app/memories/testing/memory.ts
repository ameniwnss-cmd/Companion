import { Memory } from '../memory';

export function memory(overrides: Partial<Memory> = {}): Memory {
  return {
    id: 'm1',
    kind: 'goal',
    content: 'Run a 5k by March',
    created_at: '2037-11-18T10:00:00Z',
    updated_at: '2037-11-18T10:00:00Z',
    expires_at: null,
    source_quote: null,
    ...overrides,
  };
}
