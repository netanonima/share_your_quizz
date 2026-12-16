import { Component, ChangeDetectionStrategy, LOCALE_ID, inject } from '@angular/core';
import { FormControl, Validators, FormGroup, FormGroupDirective, NgForm, AbstractControl } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ErrorStateMatcher } from '@angular/material/core';
import { ApiService } from '../../services/api/api.service';
import { NotifyService } from '../../services/notify.service';
import { fieldError, passwordsMatch } from '../../shared/form-errors';

/** Shows the "again" field in error when the two passwords differ. */
export class MismatchMatcher implements ErrorStateMatcher {
  isErrorState(control: AbstractControl | null, form: FormGroupDirective | NgForm | null): boolean {
    const touched = !!control && (control.touched || !!form?.submitted);
    return touched && (!!control?.invalid || !!control?.parent?.hasError('mismatch'));
  }
}

@Component({
  selector: 'app-register',
  templateUrl: './register.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class RegisterComponent {
  private readonly apiService = inject(ApiService);
  private readonly notify = inject(NotifyService);
  private readonly locale = inject(LOCALE_ID);

  readonly registerForm = new FormGroup({
    username: new FormControl('', [Validators.required, Validators.minLength(4), Validators.maxLength(24), Validators.pattern(/^[A-Za-z0-9_.-]+$/)]),
    email: new FormControl('', [Validators.required, Validators.email, Validators.maxLength(254)]),
    passwords: new FormGroup({
      password: new FormControl('', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]),
      confirmPassword: new FormControl('', [Validators.required])
    }, { validators: passwordsMatch })
  });
  readonly mismatchMatcher = new MismatchMatcher();
  readonly mismatchText = $localize`:@@passwordsMismatch:The passwords are different`;
  showPassword = false;
  sending = false;
  /** E-mail address the confirmation was sent to. */
  sentTo = '';

  error(name: string): string {
    return fieldError(this.registerForm.get(name));
  }

  mismatch(): boolean {
    return !!this.registerForm.get('passwords')?.hasError('mismatch');
  }

  register() {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }
    const value = this.registerForm.getRawValue();
    this.sending = true;
    this.apiService.register({
      username: value.username,
      email: value.email,
      password: value.passwords.password,
      // The confirmation e-mail is written in the language of the page.
      language: this.locale.split('-')[0]
    }).subscribe({
      next: () => {
        this.sending = false;
        this.sentTo = value.email ?? '';
      },
      error: (error: HttpErrorResponse) => {
        this.sending = false;
        this.notify.error(error.status === 409
          ? $localize`:@@registerTaken:This username or e-mail is already in use`
          : undefined);
      }
    });
  }
}
