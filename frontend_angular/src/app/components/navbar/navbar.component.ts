import { Component, OnInit, ChangeDetectionStrategy, LOCALE_ID, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth/auth.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { LanguageService } from '../../services/language/language.service';

/** The pages that use the whole screen (game screens): no header, no footer. */
const FULL_SCREEN = [/^\/(host|join)(\/|$|\?)/, /^\/quizzes\/\d+\/leaderboards/];

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class NavbarComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly languageService = inject(LanguageService);

  readonly currentLanguage = inject(LOCALE_ID).split('-')[0];
  readonly languages = [
    { code: 'en', name: 'English' },
    { code: 'fr', name: 'Français' },
    { code: 'de', name: 'Deutsch' },
    { code: 'it', name: 'Italiano' },
    { code: 'es', name: 'Español' },
  ];
  inGame = false;

  ngOnInit() {
    const isFullScreen = (url: string) => FULL_SCREEN.some((re) => re.test(url));
    this.inGame = isFullScreen(this.router.url);
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe((e) => (this.inGame = isFullScreen((e as NavigationEnd).urlAfterRedirects)));

    if (this.authService.isAuthenticated() && this.authService.isExpired()) {
      this.authService.clear();
      this.router.navigate(['/login']);
    }
  }

  initial(): string {
    return (this.authService.getUsername().charAt(0) || '?').toUpperCase();
  }

  logout() {
    this.authService.clear();
    this.router.navigate(['/']);
    this.snackBar.open($localize`:@@logoutSuccessful:Logout successful`, $localize`:@@closeSnackbar:Close`, {
      panelClass: ['snackbar-success'],
      duration: 3000
    });
  }

  changeLanguage(lang: string) {
    if (lang !== this.currentLanguage) {
      this.languageService.changeLanguage(lang, this.router.url);
    }
  }
}
