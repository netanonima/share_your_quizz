import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

/** Short messages at the bottom of the screen. */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private readonly snackBar = inject(MatSnackBar);

  ok(message: string) {
    this.snackBar.open(message, $localize`:@@closeSnackbar:Close`, {
      panelClass: ['snackbar-success'],
      duration: 2500
    });
  }

  error(message = $localize`:@@errorOccurred:An error occurred`) {
    this.snackBar.open(message, $localize`:@@closeSnackbar:Close`, {
      panelClass: ['snackbar-warning'],
      duration: 4000
    });
  }
}
