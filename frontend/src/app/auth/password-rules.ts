import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PASSWORD_RULES } from './password';

@Component({
  selector: 'app-password-rules',
  template: `
    <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Password rules">
      @for (rule of rules; track rule.label) {
        <li
          [class]="rule.met(password()) ? 'font-bold text-mint-deep' : 'text-ink-muted'"
          [attr.data-met]="rule.met(password())"
        >
          <span aria-hidden="true">{{ rule.met(password()) ? '✓' : '○' }}</span>
          {{ rule.label }}
        </li>
      }
    </ul>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasswordRules {
  readonly password = input.required<string>();
  protected readonly rules = PASSWORD_RULES;
}
