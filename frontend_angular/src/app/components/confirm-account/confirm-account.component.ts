import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api/api.service';
import { NotifyService } from '../../services/notify.service';
import { fieldError } from '../../shared/form-errors';

@Component({
  selector: 'app-confirm-account',
  templateUrl: './confirm-account.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ConfirmAccountComponent implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly form = new FormGroup({
    username: new FormControl('', [Validators.required, Validators.minLength(4), Validators.maxLength(24)]),
    confirmationToken: new FormControl('', [Validators.required, Validators.minLength(10), Validators.maxLength(255)]),
  });
  /** Opened from the e-mail: username and code are in the link. */
  fromLink = false;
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

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.sending = true;
    this.apiService.confirmAccount({
      username: value.username,
      confirmation_token: value.confirmationToken
    }).subscribe({
      next: () => {
        this.notify.ok($localize`:@@accountConfirmed:Account confirmed with success. Please login`);
        this.router.navigate(['/login']);
      },
      error: () => {
        this.sending = false;
        this.notify.error($localize`:@@accountConfirmationFailed:Account confirmation failed`);
      }
    });
  }
}
