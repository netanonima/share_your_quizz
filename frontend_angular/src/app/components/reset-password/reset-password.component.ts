import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api/api.service';
import { NotifyService } from '../../services/notify.service';
import { fieldError, passwordsMatch } from '../../shared/form-errors';
import { MismatchMatcher } from '../register/register.component';

@Component({
  selector: 'app-reset-password',
  templateUrl: './reset-password.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ResetPasswordComponent implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly form = new FormGroup({
    username: new FormControl('', [Validators.required, Validators.minLength(4), Validators.maxLength(24)]),
    confirmationToken: new FormControl('', [Validators.required, Validators.minLength(10), Validators.maxLength(255)]),
    passwords: new FormGroup({
      password: new FormControl('', [Validators.required, Validators.minLength(8), Validators.maxLength(128)]),
      confirmPassword: new FormControl('', [Validators.required])
    }, { validators: passwordsMatch }),
  });
  readonly mismatchMatcher = new MismatchMatcher();
  readonly mismatchText = $localize`:@@passwordsMismatch:The passwords are different`;
  /** Opened from the e-mail: username and code are in the link. */
  fromLink = false;
  showPassword = false;
  sending = false;

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const username = params.get('username');
    const token = params.get('token');
    this.form.patchValue({ username, confirmationToken: token });
    this.fromLink = !!username && !!token;
  }

  error(name: string): string {
    return fieldError(this.form.get(name));
  }

  mismatch(): boolean {
    return !!this.form.get('passwords')?.hasError('mismatch');
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.sending = true;
    this.apiService.resetPassword({
      username: value.username,
      password: value.passwords.password,
      confirmation_token: value.confirmationToken
    }).subscribe({
      next: () => {
        this.notify.ok($localize`:@@passwordResetSuccess:Password reset success, please login`);
        this.router.navigate(['/login']);
      },
      error: () => {
        this.sending = false;
        this.notify.error($localize`:@@resetFailed:This link is no longer valid. Ask for a new one.`);
      }
    });
  }
}
