import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Button } from '../ui/button';
import { FormField } from '../ui/form-field';
import { afterToday, fieldError, localDay } from '../ui/validators';

@Component({
  selector: 'app-reschedule-form',
  imports: [ReactiveFormsModule, Button, FormField],
  template: `
    <form
      class="flex flex-wrap items-end justify-center gap-2 text-left"
      novalidate
      aria-label="Move to another day"
      [formGroup]="form"
      (ngSubmit)="submit()"
    >
      <app-form-field label="Another day" controlId="due-day" [error]="error()">
        <input id="due-day" type="date" class="field" formControlName="day" [min]="earliest" />
      </app-form-field>
      <button app-button type="submit">Move it</button>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RescheduleForm {
  readonly picked = output<string>();

  protected readonly earliest = localDay(1);
  protected readonly form = new FormGroup({
    day: new FormControl(this.earliest, {
      nonNullable: true,
      validators: [Validators.required, afterToday],
    }),
  });
  private attempted = false;

  protected error(): string | null {
    return fieldError(this.form.controls.day, this.attempted, {
      required: 'Pick a day.',
      past: 'Pick a day after today.',
    });
  }

  protected submit(): void {
    this.attempted = true;
    if (this.form.valid) {
      this.picked.emit(this.form.getRawValue().day);
    }
  }
}
