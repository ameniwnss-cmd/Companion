import { AbstractControl, ValidationErrors } from '@angular/forms';

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { blank: true };
}

export function fieldError(
  control: AbstractControl,
  submitted: boolean,
  messages: Record<string, string>,
): string | null {
  if (!submitted && !control.touched) {
    return null;
  }
  const error = Object.keys(messages).find((key) => control.hasError(key));
  return error ? messages[error] : null;
}
