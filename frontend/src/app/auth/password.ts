import { AbstractControl, ValidationErrors } from '@angular/forms';

export interface PasswordRule {
  label: string;
  met: (password: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  { label: '8 to 128 characters', met: (p) => p.length >= 8 && p.length <= 128 },
  { label: 'A letter', met: (p) => /\p{L}/u.test(p) },
  { label: 'A number', met: (p) => /\d/.test(p) },
];

export function strongPassword(control: AbstractControl<string>): ValidationErrors | null {
  return PASSWORD_RULES.every((rule) => rule.met(control.value)) ? null : { weak: true };
}
