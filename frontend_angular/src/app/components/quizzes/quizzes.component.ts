import { Component, OnInit, ChangeDetectionStrategy, LOCALE_ID, inject, signal } from '@angular/core';
import { ApiService } from '../../services/api/api.service';
import { NotifyService } from '../../services/notify.service';
import { QuizzActionsService } from '../../services/quizz-actions.service';
import { Quizz } from './quizz.interface';
import { relativeTime } from '../../services/relative-time';

@Component({
  selector: 'app-quizzes',
  templateUrl: './quizzes.component.html',
  styleUrls: ['./quizzes.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class QuizzesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly notify = inject(NotifyService);
  private readonly actions = inject(QuizzActionsService);
  private readonly locale = inject(LOCALE_ID);

  readonly quizzes = signal<Quizz[]>([]);
  readonly loaded = signal(false);
  /** Id of the quizz whose game is being opened. */
  readonly starting = signal<number | null>(null);

  ngOnInit(): void {
    this.api.getQuizzes().subscribe({
      next: (result: Quizz[]) => {
        // Most recently edited first.
        const time = (q: Quizz) => new Date(q.modified_on ?? q.created_on).getTime();
        this.quizzes.set([...result].sort((a, b) => time(b) - time(a)));
        this.loaded.set(true);
      },
      error: () => {
        this.loaded.set(true);
        this.notify.error();
      }
    });
  }

  initial(name: string): string {
    return (name.trim().charAt(0) || '?').toUpperCase();
  }

  edited(q: Quizz): string {
    const rel = relativeTime(q.modified_on ?? q.created_on, this.locale);
    return $localize`:@@quizzEdited:Edited ${rel}:when:`;
  }

  add() {
    this.actions.create();
  }

  rename(q: Quizz) {
    this.actions.rename(q);
  }

  settings(q: Quizz) {
    this.actions.settings(q);
  }

  async remove(q: Quizz) {
    if (await this.actions.remove(q)) {
      this.quizzes.update((list) => list.filter((item) => item.id !== q.id));
    }
  }

  async play(q: Quizz) {
    this.starting.set(q.id);
    await this.actions.play(q);
    this.starting.set(null);
  }
}
