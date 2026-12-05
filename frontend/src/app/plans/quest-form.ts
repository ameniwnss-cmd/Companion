import { formatDate } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnChanges,
  booleanAttribute,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Autofocus } from '../ui/autofocus';
import { Button } from '../ui/button';
import { FormField } from '../ui/form-field';
import { notBlank } from '../ui/validators';
import { QuestDraft, Task } from './quest-store';
import { WEEK_ORDER } from './repeat';

export const TITLE_LIMIT = 200;

function localInput(iso: string | null): string {
  return iso ? formatDate(iso, "yyyy-MM-dd'T'HH:mm", 'en-US') : '';
}

@Component({
  selector: 'app-quest-form',
  imports: [ReactiveFormsModule, Autofocus, Button, FormField],
  template: `
    <form
      class="cozy-tile grid gap-3 p-3.5"
      novalidate
      [formGroup]="form"
      [attr.aria-label]="task() ? 'Edit quest' : 'New quest'"
      (ngSubmit)="submit()"
    >
      <app-form-field label="Quest" controlId="quest-title" [error]="titleError()">
        <input
          id="quest-title"
          class="field"
          formControlName="title"
          autocomplete="off"
          appAutofocus
        />
      </app-form-field>

      <label class="flex items-center gap-2 text-sm font-bold">
        <input
          type="checkbox"
          class="size-6 accent-mint-deep scheme-light"
          formControlName="repeats"
        />
        It repeats
      </label>

      @if (form.controls.repeats.value) {
        <fieldset class="grid gap-1">
          <legend class="text-sm font-bold">Days</legend>
          <div class="flex flex-wrap gap-1.5">
            @for (day of week; track day) {
              <button
                app-button
                variant="tab"
                type="button"
                class="capitalize"
                [active]="form.controls.days.value.includes(day)"
                [attr.aria-pressed]="form.controls.days.value.includes(day)"
                [attr.aria-label]="day"
                (click)="toggleDay(day)"
              >
                {{ day.slice(0, 3) }}
              </button>
            }
          </div>
          @if (daysError(); as message) {
            <p class="text-sm font-bold text-danger" role="alert">{{ message }}</p>
          }
        </fieldset>
        <app-form-field label="Time of day (optional)" controlId="quest-time">
          <input id="quest-time" type="time" class="field" formControlName="time" />
        </app-form-field>
      } @else {
        <app-form-field label="Due (optional)" controlId="quest-due" [error]="dueError()">
          <input id="quest-due" type="datetime-local" class="field" formControlName="due" />
        </app-form-field>
      }

      <div class="flex gap-2">
        <button app-button variant="primary" type="submit" [disabled]="busy()">
          {{ task() ? 'Save changes' : 'Add quest' }}
        </button>
        <button app-button type="button" (click)="cancelled.emit()">Cancel</button>
      </div>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestForm implements OnChanges {
  readonly task = input<Task | null>(null);
  readonly busy = input(false, { transform: booleanAttribute });
  readonly saved = output<QuestDraft>();
  readonly cancelled = output();

  protected readonly week = WEEK_ORDER;
  private readonly submitted = signal(false);

  protected readonly form = new FormGroup(
    {
      title: new FormControl('', {
        nonNullable: true,
        validators: [notBlank, Validators.maxLength(TITLE_LIMIT)],
      }),
      repeats: new FormControl(false, { nonNullable: true }),
      days: new FormControl<string[]>([], { nonNullable: true }),
      time: new FormControl('', { nonNullable: true }),
      due: new FormControl('', { nonNullable: true }),
    },
    { validators: (group) => this.scheduleErrors(group) },
  );

  ngOnChanges(): void {
    const task = this.task();
    this.submitted.set(false);
    this.form.reset({
      title: task?.title ?? '',
      repeats: !!task?.repeat_days,
      days: [...(task?.repeat_days ?? [])],
      time: task?.time_of_day?.slice(0, 5) ?? '',
      due: localInput(task?.due_at ?? null),
    });
  }

  protected toggleDay(day: string): void {
    const days = this.form.controls.days.value;
    this.form.controls.days.setValue(
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day],
    );
  }

  protected titleError(): string | null {
    const title = this.form.controls.title;
    if (!this.submitted() && !title.touched) {
      return null;
    }
    if (title.hasError('blank')) {
      return 'Give the quest a name.';
    }
    return title.hasError('maxlength') ? `Keep it under ${TITLE_LIMIT} characters.` : null;
  }

  protected daysError(): string | null {
    return this.submitted() && this.form.hasError('noDays') ? 'Pick at least one day.' : null;
  }

  protected dueError(): string | null {
    return this.form.hasError('pastDue') ? 'Pick a time in the future.' : null;
  }

  protected submit(): void {
    this.submitted.set(true);
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      return;
    }
    const { title, repeats, days, time, due } = this.form.getRawValue();
    this.saved.emit({
      title: title.trim(),
      due_at: repeats ? null : this.dueAt(due),
      repeat_days: repeats ? WEEK_ORDER.filter((day) => days.includes(day)) : null,
      time_of_day: repeats && time ? time : null,
    });
  }

  private dueAt(due: string): string | null {
    const original = this.task()?.due_at ?? null;
    if (due === localInput(original)) {
      return original;
    }
    return due ? new Date(due).toISOString() : null;
  }

  private scheduleErrors(group: AbstractControl): ValidationErrors | null {
    const { repeats, days, due } = group.value as {
      repeats: boolean;
      days: string[];
      due: string;
    };
    if (repeats) {
      return days.length ? null : { noDays: true };
    }
    const changed = due !== localInput(this.task()?.due_at ?? null);
    return due && changed && new Date(due).getTime() <= Date.now() ? { pastDue: true } : null;
  }
}
