import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  LOCALE_ID,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { QRCodeComponent } from 'angularx-qrcode';
import { BACKEND_URL } from '../../constants';
import { AuthService } from '../../services/auth/auth.service';
import { GameSocketService } from '../game-socket.service';
import { HostView, MediaView } from '../game.types';
import {
  ContinueButtonComponent,
  ShapeComponent,
  choiceClass,
} from '../shared';

const STAGE_W = 1280;
const STAGE_H = 720;

@Component({
  selector: 'app-host',
  standalone: true,
  imports: [NgTemplateOutlet, QRCodeComponent, RouterLink, ShapeComponent, ContinueButtonComponent],
  providers: [GameSocketService],
  templateUrl: './host.component.html',
  styleUrl: './host.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HostComponent implements OnInit {
  private readonly game = inject(GameSocketService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly locale = inject(LOCALE_ID);

  readonly state = this.game.hostState;
  readonly error = this.game.error;
  readonly connected = this.game.connected;
  /** The stage is drawn at 1280×720 and scaled to the screen. */
  readonly scale = signal(1);
  readonly choiceClass = choiceClass;

  readonly joinUrl = computed(() => {
    const s = this.state();
    return s ? `${window.location.origin}${s.joinPath}` : '';
  });
  readonly joinHost = computed(() => {
    const s = this.state();
    return s ? `${window.location.host}/${s.locale}/join` : '';
  });
  readonly codeLetters = computed(() => (this.state()?.code ?? '').split(''));
  readonly steps = computed(() => {
    const s = this.state();
    if (!s) return [];
    const current = s.questionIndex;
    return Array.from({ length: s.questionCount }, (_, i) =>
      i < current ? 'done' : i === current ? 'current' : '',
    );
  });
  readonly maxCount = computed(() =>
    Math.max(1, ...(this.state()?.distribution ?? []).map((d) => d.count)),
  );
  readonly podium = computed(() => {
    const ranking = this.state()?.ranking ?? [];
    // On screen: 2nd, 1st, 3rd
    return [ranking.at(1), ranking.at(0), ranking.at(2)];
  });
  readonly rest = computed(() => (this.state()?.ranking ?? []).slice(3, 8));
  readonly continueLabel = computed(() => {
    const s = this.state();
    switch (s?.phase) {
      case 'lobby':
        return $localize`:@@gameHostStart:Start the game`;
      case 'listening':
        return $localize`:@@gameHostShowChoices:Show the choices`;
      case 'question':
        return $localize`:@@gameHostCloseQuestion:Close the question`;
      case 'reveal':
        return s.question && s.question.index === s.questionCount - 1
          ? $localize`:@@gameHostShowPodium:Show the podium`
          : $localize`:@@gameHostShowRanking:Show the ranking`;
      case 'scoreboard':
        return $localize`:@@gameHostNextQuestion:Next question`;
      case 'podium':
        return $localize`:@@gameHostSaveScores:Save the scores`;
      default:
        return '';
    }
  });
  readonly errorText = computed(() => {
    const e = this.error();
    if (!e) return '';
    switch (e.code) {
      case 'NO_PLAYERS':
        return $localize`:@@gameErrNoPlayers:Nobody has joined yet.`;
      case 'FORBIDDEN':
        return $localize`:@@gameErrForbidden:This game is not yours.`;
      case 'GAME_OVER':
        return $localize`:@@gameErrGameOver:This game is over.`;
      case 'UNAUTHORIZED':
        return $localize`:@@gameErrUnauthorized:Your session has expired. Log in again.`;
      case 'HOST_REPLACED':
        return $localize`:@@gameErrHostReplaced:This game was opened in another window.`;
      case 'NO_QUESTIONS':
        return $localize`:@@gameErrNoQuestions:This quizz has no questions.`;
      default:
        return $localize`:@@gameErrGeneric:Something went wrong.`;
    }
  });

  ngOnInit(): void {
    this.fit();
    const token = this.auth.getToken();
    if (!token) {
      void this.router.navigate(['/login']);
      return;
    }
    const sessionId = Number(this.route.snapshot.paramMap.get('sessionId'));
    this.game.connectAsHost(sessionId, token, this.locale.slice(0, 2));
  }

  @HostListener('window:resize')
  fit(): void {
    this.scale.set(
      Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H),
    );
  }

  continue(): void {
    this.game.continue();
  }

  kick(id: string): void {
    this.game.kick(id);
  }

  finishWithoutSaving(): void {
    this.game.save('none');
  }

  fullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }

  mediaUrl(media: MediaView): string {
    return `${BACKEND_URL}${media.url}`;
  }

  countOf(s: HostView, choiceId: number): number {
    return s.distribution?.find((d) => d.choiceId === choiceId)?.count ?? 0;
  }

  /** Stable color for a pseudo. */
  avatar(pseudo: string): string {
    let h = 0;
    for (const ch of pseudo) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return choiceClass(Math.abs(h));
  }

  initial(pseudo: string): string {
    return [...pseudo][0]?.toUpperCase() ?? '?';
  }

  fmt(n: number): string {
    return n.toLocaleString(this.locale);
  }

  move(row: { prevRank: number; rank: number }): number {
    return row.prevRank - row.rank;
  }
}
