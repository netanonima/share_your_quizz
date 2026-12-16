import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  LOCALE_ID,
  OnDestroy,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { QRCodeComponent } from 'angularx-qrcode';
import { BACKEND_URL } from '../../constants';
import { AuthService } from '../../services/auth/auth.service';
import { GameSocketService } from '../game-socket.service';
import { HostView, MediaView } from '../game.types';
import { AudioPlayerComponent, ProgressiveImageComponent } from '../media';
import {
  ContinueButtonComponent,
  ShapeComponent,
  choiceClass,
} from '../shared';

/** Height of a scoreboard line, gap included. */
const ROW_H = 48;
const COUNT_MS = 1800;
const PODIUM_STEP_MS = 1400;
const STAGE_W = 1280;
const STAGE_H = 720;

@Component({
  selector: 'app-host',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    FormsModule,
    QRCodeComponent,
    RouterLink,
    ShapeComponent,
    ContinueButtonComponent,
    AudioPlayerComponent,
    ProgressiveImageComponent,
  ],
  providers: [GameSocketService],
  templateUrl: './host.component.html',
  styleUrl: './host.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HostComponent implements OnInit, OnDestroy {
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
  readonly rowHeight = ROW_H;

  // Save step: 'b<id>' (existing leaderboard), 'new' or 'none'.
  readonly saveChoice = signal<string>('');
  readonly newBoardName = signal('');
  readonly saving = signal(false);
  readonly saveSelection = computed(() => {
    const boards = this.state()?.leaderboards ?? [];
    return this.saveChoice() || (boards.length ? `b${boards[0].id}` : 'new');
  });

  // Scoreboard animation: 'before' (old scores, old order), 'count'
  // (scores going up), 'after' (new order).
  readonly boardStage = signal<'before' | 'count' | 'after'>('after');
  readonly boardT = signal(1);
  // Podium reveal: 0 suspense, 1 third, 2 second, 3 winner + confetti.
  readonly podiumStep = signal(3);
  readonly confetti = Array.from({ length: 44 }, (_, i) => ({
    left: (i * 97) % 1270,
    color: ['#e5484d', '#3e7bfa', '#f5b70a', '#22b07d', '#c9c0ff'][i % 5],
    delay: ((i * 0.37) % 2.4).toFixed(2),
    duration: (2.2 + (i % 5) * 0.3).toFixed(1),
  }));
  private timers: ReturnType<typeof setTimeout>[] = [];
  private frame = 0;
  private animatedBoard = -1;
  private animatedPodium = false;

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
  readonly boardRows = computed(() => {
    const s = this.state();
    const rows = s?.scoreboard ?? [];
    const stage = this.boardStage();
    const t = this.boardT();
    // Scores as shown right now: they count up from the old to the new one.
    const shown = rows.map((r) => ({
      row: r,
      score: Math.round(r.prevScore + r.gain * (stage === 'before' ? 0 : t)),
    }));
    // Order by the score on screen, so a player overtakes another the moment
    // their counting score passes it. Before counting: the old order.
    const ordered = [...shown].sort((a, b) =>
      stage === 'before'
        ? a.row.prevRank - b.row.prevRank || a.row.rank - b.row.rank
        : b.score - a.score || a.row.rank - b.row.rank,
    );
    return shown.map((item) => {
      const pos = ordered.indexOf(item);
      // Rank as shown: ex aequo share it, like the real ranking.
      const liveRank =
        stage === 'before'
          ? item.row.prevRank
          : stage === 'after'
            ? item.row.rank
            : ordered.findIndex((o) => o.score === item.score) + 1;
      return {
        ...item.row,
        top: pos * ROW_H,
        shownRank: liveRank,
        shownScore: item.score,
        showGain: stage !== 'before' && item.row.gain > 0,
        showMove: stage === 'after' && (s?.questionIndex ?? 0) > 0,
      };
    });
  });
  readonly podiumCaption = computed(() => {
    // Ex aequo winners are all named.
    const winner = (this.state()?.ranking ?? [])
      .filter((r) => r.rank === 1)
      .map((r) => r.pseudo)
      .join(' & ');
    switch (this.podiumStep()) {
      case 0:
        return $localize`:@@gamePodiumSuspense:And on the podium…`;
      case 1:
        return $localize`:@@gamePodiumThird:Third place!`;
      case 2:
        return $localize`:@@gamePodiumSecond:Second place!`;
      default:
        return $localize`:@@gamePodiumWinner:${winner}:winner: wins!`;
    }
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
          : $localize`:@@gameHostShowQuestionRanking:Show the question ranking`;
      case 'questionRanking':
        return $localize`:@@gameHostShowOverallRanking:Show the overall ranking`;
      case 'scoreboard':
        return $localize`:@@gameHostNextQuestion:Next question`;
      case 'podium':
        // Not before the winner is revealed.
        return this.podiumStep() >= 3
          ? $localize`:@@gameHostSaveScores:Save the scores`
          : '';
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
      case 'NAME_REQUIRED':
        return $localize`:@@gameErrNameRequired:Give the new leaderboard a name.`;
      case 'PSEUDO_CONFLICT':
        return $localize`:@@gameErrPseudoConflict:A pseudo of this game is already in a leaderboard of this quizz. Choose another leaderboard or don't save.`;
      case 'LEADERBOARD_NOT_FOUND':
        return $localize`:@@gameErrBoardNotFound:This leaderboard no longer exists.`;
      case 'NO_QUESTIONS':
        return $localize`:@@gameErrNoQuestions:This quizz has no questions.`;
      default:
        return $localize`:@@gameErrGeneric:Something went wrong.`;
    }
  });

  constructor() {
    // Start the animations when their step begins (once per step). They are
    // part of the show for the audience in front of the TV, so they ignore
    // the host computer's "reduce animations" setting.
    effect(() => {
      const s = this.state();
      if (!s) return;
      untracked(() => {
        if (s.phase === 'scoreboard' && s.questionIndex !== this.animatedBoard) {
          this.animatedBoard = s.questionIndex;
          this.playBoard();
        }
        if (s.phase === 'podium' && !this.animatedPodium) {
          this.animatedPodium = true;
          this.playPodium();
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.stopAnimations();
  }

  private stopAnimations(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    cancelAnimationFrame(this.frame);
  }

  private playBoard(): void {
    this.stopAnimations();
    this.boardStage.set('before');
    this.boardT.set(0);
    this.timers.push(
      setTimeout(() => {
        const start = performance.now();
        const step = (now: number) => {
          const p = Math.min(1, (now - start) / COUNT_MS);
          this.boardStage.set('count');
          this.boardT.set(1 - Math.pow(1 - p, 3));
          if (p < 1) this.frame = requestAnimationFrame(step);
          else this.timers.push(setTimeout(() => this.boardStage.set('after'), 250));
        };
        this.frame = requestAnimationFrame(step);
      }, 600),
    );
  }

  private playPodium(): void {
    this.stopAnimations();
    this.podiumStep.set(0);
    [1, 2, 3].forEach((step) =>
      this.timers.push(setTimeout(() => this.podiumStep.set(step), PODIUM_STEP_MS * step)),
    );
  }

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

  saveScores(): void {
    const choice = this.saveSelection();
    if (choice === 'new' && !this.newBoardName().trim()) return;
    this.saving.set(true);
    setTimeout(() => this.saving.set(false), 1500);
    if (choice === 'none') this.game.save({ mode: 'none' });
    else if (choice === 'new') this.game.save({ mode: 'new', name: this.newBoardName().trim() });
    else this.game.save({ mode: 'existing', leaderboardId: Number(choice.slice(1)) });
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

  seconds(ms: number): string {
    return (ms / 1000).toLocaleString(this.locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  }

  move(row: { prevRank: number; rank: number }): number {
    return row.prevRank - row.rank;
  }
}
