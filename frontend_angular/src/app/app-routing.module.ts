import { NgModule, inject } from '@angular/core';
import { CanActivateFn, Router, RouterModule, Routes } from '@angular/router';
import { HomeComponent } from './components/home/home.component';
import { LoginComponent } from './components/login/login.component';
import { RegisterComponent } from './components/register/register.component';
import { QuizzesComponent } from './components/quizzes/quizzes.component';
import { QuizzComponent } from './components/quizz/quizz.component';
import { ConfirmAccountComponent } from './components/confirm-account/confirm-account.component';
import { ResetPasswordComponent } from './components/reset-password/reset-password.component';
import { ResetPasswordRetrieveComponent } from './components/reset-password-retrieve/reset-password-retrieve.component';
import { PageNotFoundComponent } from './components/page-not-found/page-not-found.component';
import { HostComponent } from './game/host/host.component';
import { JoinComponent } from './game/join/join.component';
import { LeaderboardsComponent } from './game/leaderboards/leaderboards.component';
import { AuthService } from './services/auth/auth.service';

/** Pages for logged-in users: the others go to the login page. */
const loggedIn: CanActivateFn = () =>
  inject(AuthService).isAuthenticated() || inject(Router).parseUrl('/login');

const routes: Routes = [
  {path: '', component: HomeComponent},
  {path: 'login', component: LoginComponent},
  {path: 'register', component: RegisterComponent},
  {path: 'quizzes', component: QuizzesComponent, canActivate: [loggedIn]},
  {path: 'quizzes/:quizzId', component: QuizzComponent, canActivate: [loggedIn]},
  {path: 'quizzes/:quizzId/leaderboards', component: LeaderboardsComponent},
  {path: 'confirm-account', component: ConfirmAccountComponent},
  {path: 'reset-password', component: ResetPasswordComponent},
  {path: 'reset-password-retrieve', component: ResetPasswordRetrieveComponent},
  {path: 'host/:sessionId', component: HostComponent},
  {path: 'join/:code', component: JoinComponent},
  {path: 'join', component: JoinComponent},
  // Pages of the previous version: questions and choices are now edited on the quizz page.
  {path: 'questions', redirectTo: 'quizzes'},
  {path: 'choices', redirectTo: 'quizzes'},
  {path: '**', pathMatch: 'full', component: PageNotFoundComponent}
];

@NgModule({
  imports: [RouterModule.forRoot(routes, {useHash: false, scrollPositionRestoration: 'top'})],
  exports: [RouterModule]
})
export class AppRoutingModule { }
