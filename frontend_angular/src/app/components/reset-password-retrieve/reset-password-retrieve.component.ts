import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { ApiService } from '../../services/api/api.service';
import { NotifyService } from '../../services/notify.service';
import { fieldError } from '../../shared/form-errors';

@Component({
  selector: 'app-reset-password-retrieve',
  templateUrl: './reset-password-retrieve.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ResetPasswordRetrieveComponent {
  private readonly apiService = inject(ApiService);
  private readonly notify = inject(NotifyService);

  readonly form = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email, Validators.maxLength(254)]),
  });
  sending = false;
  sent = false;

  error(name: string): string {
    return fieldError(this.form.get(name));
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.sending = true;
    this.apiService.resetPasswordRetrieve(this.form.value).subscribe({
      next: () => {
        this.sending = false;
        this.sent = true;
      },
      error: () => {
        this.sending = false;
        this.notify.error();
      }
    });
  }
}
