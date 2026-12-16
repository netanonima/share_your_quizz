import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { GameSocketService } from '../game-socket.service';
import { ShapeComponent, choiceClass, ordinal } from '../shared';

const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

@Component({
  selector: 'app-join',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, ShapeComponent],
  providers: [GameSocketService],
  templateUrl: './join.component.html',
  styleUrl: './join.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JoinComponent implements OnInit {
  private readonly game = inject(GameSocketService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);

  readonly state = this.game.playerState;
  readonly error = this.game.error;
  readonly connected = this.game.connected;
  readonly kicked = this.game.kicked;
  readonly choiceClass = choiceClass;

  readonly code = signal('');
  readonly codeInput = signal('');
  readonly pseudo = signal('');
  /** True while waiting for the server to recognize a saved player. */
  readonly resuming = signal(false);
  readonly sending = signal(false);

  readonly progress = computed(() => {
    const s = this.state();
    return s ? ((s.questionIndex + 1) / s.questionCount) * 100 : 0;
  });
  readonly rank = computed(() => {
    const s = this.state();
    const r = s?.final?.rank ?? s?.result?.standing?.rank ?? 0;
    return ordinal(r, this.locale);
  });
  readonly move = computed(() => {
    const r = this.state()?.result?.standing;
    return r ? r.prevRank - r.rank : 0;
  });
  readonly errorText = computed(() => {
    const e = this.error();
    if (!e) return '';
    switch (e.code) {
      case 'PSEUDO_TAKEN':
        return $localize`:@@gameErrPseudoTaken:This pseudo was already given for this quizz. Pick another one.`;
      case 'PSEUDO_INVALID':
        return $localize`:@@gameErrPseudoInvalid:Your pseudo must have between 2 and 20 characters.`;
      case 'GAME_NOT_FOUND':
        return $localize`:@@gameErrNotFound:No game with this code. Check the code on the main screen.`;
      case 'GAME_OVER':
        return $localize`:@@gameErrGameOver:This game is over.`;
      case 'GAME_FULL':
        return $localize`:@@gameErrFull:This game is full.`;
      case 'ALREADY_ANSWERED':
      case 'ANSWERS_CLOSED':
        return '';
      default:
        return $localize`:@@gameErrGeneric:Something went wrong.`;
    }
  });

  ngOnInit(): void {
    const code = (this.route.snapshot.paramMap.get('code') ?? '').toUpperCase();
    if (!CODE_RE.test(code)) return; // shows the code form
    this.code.set(code);
    this.game.connectAsPlayer();
    const token = this.game.savedToken(code);
    if (token) {
      this.resuming.set(true);
      this.game.resume(code, token);
      // If the server does not know this player anymore, show the pseudo form.
      setTimeout(() => this.resuming.set(false), 3000);
    }
  }

  goToCode(): void {
    const code = this.codeInput().trim().toUpperCase();
    if (CODE_RE.test(code)) void this.router.navigate(['/join', code]);
  }

  join(): void {
    const pseudo = this.pseudo().trim();
    if (!pseudo) return;
    this.sending.set(true);
    this.game.join(this.code(), pseudo);
    setTimeout(() => this.sending.set(false), 1500);
  }

  answer(questionIndex: number, choiceId: number): void {
    this.game.answer(questionIndex, choiceId);
  }

  notMe(): void {
    this.resuming.set(false);
    this.pseudo.set('');
    this.game.forget(this.code());
  }

  answeredIndex(): number {
    const q = this.state()?.question;
    return q?.choices?.findIndex((c) => c.id === q.answeredChoiceId) ?? -1;
  }

  initial(pseudo: string): string {
    return [...pseudo][0]?.toUpperCase() ?? '?';
  }

  fmt(n: number): string {
    return n.toLocaleString(this.locale);
  }

  medal(rank: number): string {
    return rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '';
  }
}
