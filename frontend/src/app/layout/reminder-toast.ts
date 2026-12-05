import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ReminderAlerts } from '../session/reminder-alerts';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Icon } from '../ui/icon';

@Component({
  selector: 'app-reminder-toast',
  imports: [Button, Card, Icon],
  template: `
    @if (alerts.current(); as due) {
      <div
        app-card
        class="flex animate-slide items-center gap-2.5 py-2 pr-2 pl-3"
        role="status"
        data-testid="reminder-alert"
      >
        <app-icon name="bell" class="animate-ring text-amber" />
        <span>{{ due.text }}</span>
        <button
          app-button
          variant="ghost"
          type="button"
          aria-label="Dismiss reminder"
          (click)="alerts.dismiss(due.id)"
        >
          <app-icon name="close" />
        </button>
      </div>
    }
  `,
  host: { class: 'fixed top-20 right-4 z-40 max-w-[min(22rem,calc(100vw-2rem))]' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReminderToast {
  protected readonly alerts = inject(ReminderAlerts);
}
