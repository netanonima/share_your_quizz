import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** The message to show under a field, in the page's language. */
export function fieldError(control: AbstractControl | null): string {
  if (!control || !control.errors) {
    return '';
  }
  if (control.hasError('required')) {
    return $localize`:@@requiredError:You must enter a value`;
  }
  if (control.hasError('minlength')) {
    return $localize`:@@minLengthError:Minimum length is ` + control.getError('minlength').requiredLength;
  }
  if (control.hasError('maxlength')) {
    return $localize`:@@maxLengthError:Maximum length is ` + control.getError('maxlength').requiredLength;
  }
  if (control.hasError('email')) {
    return $localize`:@@hasErrorError:Not a valid email`;
  }
  if (control.hasError('pattern')) {
    return $localize`:@@usernamePatternError:Letters, digits, dots, dashes and underscores only`;
  }
  return '';
}

/** On a group with "password" and "confirmPassword". */
export const passwordsMatch: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const password = group.get('password')?.value;
  const confirm = group.get('confirmPassword')?.value;
  return password === confirm ? null : { mismatch: true };
};
