import { HttpClient, HttpHeaders } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BACKEND_URL } from '../../constants';
import { AuthService } from '../../services/auth/auth.service';

interface BoardSummary {
  id: number;
  name: string;
  created_on: string;
  games: number;
  players: number;
}

interface BoardDetail {
  id: number;
  name: string;
  entries: { rank: number; pseudo: string; score: number; played_on: string }[];
}

/** The leaderboards of one quizz, for its owner. Full screen, to project. */
@Component({
  selector: 'app-leaderboards',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './leaderboards.component.html',
  styleUrl: './leaderboards.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaderboardsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly locale = inject(LOCALE_ID);

  readonly quizzTitle = signal('');
  readonly boards = signal<BoardSummary[] | null>(null);
  readonly board = signal<BoardDetail | null>(null);
  readonly confirmDelete = signal(false);
  readonly failed = signal(false);

  private headers(): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${this.auth.getToken()}` });
  }

  ngOnInit(): void {
    if (!this.auth.getToken()) {
      void this.router.navigate(['/login']);
      return;
    }
    const quizzId = Number(this.route.snapshot.paramMap.get('quizzId'));
    this.http
      .get<{ quizz: { quizz: string }; leaderboards: BoardSummary[] }>(
        `${BACKEND_URL}/quizzs/${quizzId}/leaderboards`,
        { headers: this.headers() },
      )
      .subscribe({
        next: (res) => {
          this.quizzTitle.set(res.quizz.quizz);
          this.boards.set(res.leaderboards);
          const first = res.leaderboards.at(0);
          if (first) this.open(first.id);
        },
        error: () => this.failed.set(true),
      });
  }

  open(id: number): void {
    this.confirmDelete.set(false);
    this.http
      .get<BoardDetail>(`${BACKEND_URL}/leaderboards/${id}`, { headers: this.headers() })
      .subscribe({
        next: (board) => this.board.set(board),
        error: () => this.failed.set(true),
      });
  }

  /** First click asks for confirmation, second one deletes. */
  remove(): void {
    const board = this.board();
    if (!board) return;
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    this.http
      .delete(`${BACKEND_URL}/leaderboards/${board.id}`, { headers: this.headers() })
      .subscribe({
        next: () => {
          const rest = (this.boards() ?? []).filter((b) => b.id !== board.id);
          this.boards.set(rest);
          this.board.set(null);
          this.confirmDelete.set(false);
          const next = rest.at(0);
          if (next) this.open(next.id);
        },
        error: () => this.failed.set(true),
      });
  }

  fullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }

  date(value: string): string {
    return new Date(value).toLocaleDateString(this.locale);
  }

  fmt(n: number): string {
    return n.toLocaleString(this.locale);
  }

  medal(rank: number): string {
    return rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '';
  }
}
