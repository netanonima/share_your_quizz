import { Component, ChangeDetectionStrategy } from '@angular/core';
import {AuthService} from "../../services/auth/auth.service";

@Component({
    selector: 'app-home',
    templateUrl: './home.component.html',
    styleUrls: ['./home.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class HomeComponent {

  constructor(public authService: AuthService) {
  }
}
