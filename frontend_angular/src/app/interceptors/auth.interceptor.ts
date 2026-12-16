import { Injectable, inject } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth/auth.service';
import { NotifyService } from '../services/notify.service';

/** Sends the token with every request; back to the login page when the backend no longer accepts it. */
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notify = inject(NotifyService);

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const token = this.authService.getToken();
    const request = token ? req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) }) : req;
    return next.handle(request).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401 && token && !req.url.includes('/auth/')) {
          this.authService.clear();
          this.router.navigate(['/login']);
          this.notify.error($localize`:@@sessionExpired:Your session has expired, please log in again`);
        }
        return throwError(() => error);
      })
    );
  }
}
