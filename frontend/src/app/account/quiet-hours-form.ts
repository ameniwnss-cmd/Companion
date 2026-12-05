import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { BACKEND_UNREACHABLE } from '../data/request-state';
import { Button } from '../ui/button';
import { FormField } from '../ui/form-field';
import { QuietHoursService } from './quiet-hours.service';

function bothOrNeither(group: AbstractControl): ValidationErrors | null {
  const { start, end } = group.value as { start: string; end: string };
  if (!start !== !end) {
    return { half: true };
  }
  return start && start === end ? { same: true } : null;
}

@Component({
  selector: 'app-quiet-hours-form',
  imports: [ReactiveFormsModule, Button, FormField],
  template: `
    <p class="mb-3 text-sm">
      Between these times your companion shows reminders without saying them. Leave both empty to
      turn quiet hours off.
    </p>
    <form
      class="grid gap-3"
      novalidate
      aria-label="Quiet hours"
      [formGroup]="form"
      (ngSubmit)="save()"
    >
      <div class="flex flex-wrap gap-3">
        <app-form-field label="From" controlId="quiet-start">
          <input id="quiet-start" type="time" class="field" formControlName="start" />
        </app-form-field>
        <app-form-field label="Until" controlId="quiet-end" [error]="rangeError()">
          <input id="quiet-end" type="time" class="field" formControlName="end" />
        </app-form-field>
      </div>
      @if (result(); as message) {
        <p class="text-sm font-bold" role="status">{{ message }}</p>
      }
      <button app-button variant="primary" type="submit" class="justify-self-start">
        Save quiet hours
      </button>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuietHoursForm implements OnInit {
  private readonly service = inject(QuietHoursService);
  private attempted = false;

  protected readonly result = signal<string | null>(null);
  protected readonly form = new FormGroup(
    {
      start: new FormControl('', { nonNullable: true }),
      end: new FormControl('', { nonNullable: true }),
    },
    { validators: bothOrNeither },
  );

  async ngOnInit(): Promise<void> {
    try {
      const { start, end } = await this.service.load();
      this.form.setValue({ start: start?.slice(0, 5) ?? '', end: end?.slice(0, 5) ?? '' });
    } catch {
      this.result.set(BACKEND_UNREACHABLE);
    }
  }

  protected rangeError(): string | null {
    if (!this.attempted) {
      return null;
    }
    if (this.form.hasError('half')) {
      return 'Set both times, or neither.';
    }
    return this.form.hasError('same') ? 'The two times must differ.' : null;
  }

  protected async save(): Promise<void> {
    this.attempted = true;
    this.result.set(null);
    if (this.form.invalid) {
      return;
    }
    const { start, end } = this.form.getRawValue();
    try {
      await this.service.save({ start: start || null, end: end || null });
      this.result.set('Quiet hours saved.');
    } catch {
      this.result.set(BACKEND_UNREACHABLE);
    }
  }
}
