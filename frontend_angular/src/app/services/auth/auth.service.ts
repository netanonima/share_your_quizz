import { Injectable } from '@angular/core';

/** Ends the session a bit before the backend token expires (4 hours). */
const SESSION_MS = 3 * 60 * 60 * 1000;

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  getToken() {
    return localStorage.getItem('api_token');
  }

  isAuthenticated() {
    return !!this.getToken();
  }

  /** Called after a successful login. */
  store(token: string) {
    localStorage.setItem('api_token', token);
    localStorage.setItem('expires_at', new Date(Date.now() + SESSION_MS).toISOString());
  }

  clear() {
    localStorage.removeItem('api_token');
    localStorage.removeItem('expires_at');
  }

  isExpired() {
    const expiresAt = Date.parse(localStorage.getItem('expires_at') ?? '');
    return !Number.isNaN(expiresAt) && Date.now() > expiresAt;
  }

  /** The username written in the token, for display only. */
  getUsername(): string {
    const token = this.getToken();
    if (!token) {
      return '';
    }
    try {
      const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(
        atob(payload)
          .split('')
          .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
          .join('')
      );
      return String(JSON.parse(json).username ?? '');
    } catch {
      return '';
    }
  }
}
