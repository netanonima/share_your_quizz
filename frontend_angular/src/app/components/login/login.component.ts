import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormControl, Validators, FormGroup } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ApiService } from '../../services/api/api.service';
import { AuthService } from '../../services/auth/auth.service';
import { NotifyService } from '../../services/notify.service';
import { LoginResponse } from './login-response';
import { fieldError } from '../../shared/form-errors';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class LoginComponent {
  private readonly apiService = inject(ApiService);
  private readonly authService = inject(AuthService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);

  readonly loginForm = new FormGroup({
    username: new FormControl('', [Validators.required, Validators.minLength(4), Validators.maxLength(24)]),
    password: new FormControl('', [Validators.required, Validators.minLength(8)]),
  });
  showPassword = false;
  sending = false;

  error(name: string): string {
    return fieldError(this.loginForm.get(name));
  }

  login() {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }
    this.sending = true;
    this.apiService.login(this.loginForm.value).subscribe({
      next: (response: LoginResponse) => {
        this.authService.store(response.access_token);
        this.router.navigate(['/quizzes']);
      },
      error: (error: HttpErrorResponse) => {
        this.sending = false;
        if (error.error?.message === 'Account not confirmed') {
          this.notify.error($localize`:@@accountNotConfirmed:Your account isn't confirmed yet: open the link in the e-mail.`);
        } else {
          this.notify.error($localize`:@@loginFailed:Login failed`);
        }
      }
    });
  }
}
