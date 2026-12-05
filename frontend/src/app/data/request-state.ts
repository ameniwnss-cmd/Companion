import { signal } from '@angular/core';

export const BACKEND_UNREACHABLE = 'Could not reach the backend. Is it running?';

export function requestState() {
  const loading = signal(false);
  const error = signal<string | null>(null);

  return {
    loading: loading.asReadonly(),
    error: error.asReadonly(),
    async run(request: () => Promise<void>): Promise<void> {
      loading.set(true);
      error.set(null);
      try {
        await request();
      } catch {
        error.set(BACKEND_UNREACHABLE);
      } finally {
        loading.set(false);
      }
    },
  };
}
