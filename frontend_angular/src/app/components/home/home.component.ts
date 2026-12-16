import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth/auth.service';

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class HomeComponent {
  readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  code = '';

  /** Game codes are 6 letters and digits, in capitals. */
  setCode(value: string) {
    this.code = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  join() {
    if (this.code.length === 6) {
      this.router.navigate(['/join', this.code]);
    }
  }
}
