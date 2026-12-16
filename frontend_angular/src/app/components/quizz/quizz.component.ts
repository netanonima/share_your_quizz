import { Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../services/api/api.service';
import { NotifyService } from '../../services/notify.service';
import { QuizzActionsService } from '../../services/quizz-actions.service';
import { Quizz } from '../quizzes/quizz.interface';
import { Choice, Question } from './question.interface';
import { ManageMediaComponent, mediaIcon } from '../../modal-dialogs/manage-media/manage-media.component';

/** One page to edit a quizz: its questions, their choices and media. */
@Component({
  selector: 'app-quizz',
  templateUrl: './quizz.component.html',
  styleUrls: ['./quizz.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class QuizzComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotifyService);
  private readonly actions = inject(QuizzActionsService);
  private readonly cdr = inject(ChangeDetectorRef);

  quizz: Quizz | null = null;
  questions: Question[] = [];
  notFound = false;
  starting = false;
  adding = false;

  /** Text being edited in place: 'q<id>' for a question, 'c<id>' for a choice. */
  editing: string | null = null;
  draft = '';
  newQuestion = '';
  /** Text typed in the "Add a choice" field of each question. */
  newChoice: Record<number, string> = {};

  readonly mediaIcon = mediaIcon;
  readonly mediaTooltip = $localize`:@@questionMedia:Media`;
  readonly addMediaTooltip = $localize`:@@questionAddMedia:Add an image, a sound or a video`;
  readonly rightTooltip = $localize`:@@choiceIsRight:Right answer`;
  readonly markRightTooltip = $localize`:@@choiceMarkRight:Mark as a right answer`;
  readonly noLeaderboardTooltip = $localize`:@@noLeaderboardYet:No leaderboard yet: at the end of a game, save the scores to create one.`;

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('quizzId'));
    this.api.getQuizzes().subscribe({
      next: (list: Quizz[]) => {
        this.quizz = list.find((q) => q.id === id) ?? null;
        this.notFound = !this.quizz;
        if (this.quizz) {
          this.loadQuestions(id);
        }
      },
      error: () => this.notify.error()
    });
  }

  private loadQuestions(id: number) {
    this.api.getQuestions(String(id)).subscribe({
      next: (questions: Question[]) => {
        this.questions = questions.map((q) => ({ ...q, choices: q.choices ?? [] }));
      },
      error: () => this.notify.error()
    });
  }

  hasCorrect(q: Question): boolean {
    return q.choices.some((c) => c.is_correct);
  }

  /** Questions the game cannot ask properly yet. */
  unfinished(): number {
    return this.questions.filter((q) => q.choices.length < 2 || !this.hasCorrect(q)).length;
  }

  // Quizz

  rename() {
    if (this.quizz) {
      this.actions.rename(this.quizz);
    }
  }

  settings() {
    if (this.quizz) {
      this.actions.settings(this.quizz);
    }
  }

  async removeQuizz() {
    if (this.quizz && (await this.actions.remove(this.quizz))) {
      this.router.navigate(['/quizzes']);
    }
  }

  async play() {
    if (!this.quizz) {
      return;
    }
    if (this.unfinished() > 0) {
      const ok = await this.actions.confirm({
        title: $localize`:@@playUnfinishedTitle:Some questions are not finished`,
        message: $localize`:@@playUnfinishedText:A question needs at least 2 choices and a right answer. Play anyway?`,
        action: $localize`:@@playAnyway:Play anyway`,
      });
      if (!ok) {
        return;
      }
    }
    this.starting = true;
    await this.actions.play(this.quizz);
    this.starting = false;
  }

  // Editing a text in place

  startEdit(key: string, value: string) {
    this.editing = key;
    this.draft = value;
  }

  cancelEdit() {
    this.editing = null;
  }

  saveEdit() {
    const key = this.editing;
    const text = this.draft.trim();
    this.editing = null;
    if (!key || !text) {
      return;
    }
    const id = Number(key.slice(1));
    if (key.startsWith('q')) {
      const question = this.questions.find((q) => q.id === id);
      if (!question || question.question === text) {
        return;
      }
      const before = question.question;
      question.question = text;
      this.api.renamingQuestion(String(id), text).subscribe({
        error: () => {
          question.question = before;
          this.notify.error();
        }
      });
    } else {
      const choice = this.questions.flatMap((q) => q.choices).find((c) => c.id === id);
      if (!choice || choice.choice === text) {
        return;
      }
      const before = choice.choice;
      choice.choice = text;
      this.api.renamingChoice(String(id), text, choice.is_correct).subscribe({
        error: () => {
          choice.choice = before;
          this.notify.error();
        }
      });
    }
  }

  // Questions

  addQuestion() {
    const text = this.newQuestion.trim();
    if (!text || !this.quizz || this.adding) {
      return;
    }
    this.adding = true;
    this.api.addingQuestion(String(this.quizz.id), text).subscribe({
      next: (created: Question) => {
        this.adding = false;
        this.newQuestion = '';
        this.questions.push({ id: created.id, question: created.question, media: null, choices: [] });
        this.cdr.detectChanges();
        // Straight on to its choices.
        document.getElementById('add-choice-' + created.id)?.focus();
      },
      error: () => {
        this.adding = false;
        this.notify.error();
      }
    });
  }

  async deleteQuestion(question: Question) {
    const ok = await this.actions.confirm({
      title: $localize`:@@questionDeleteTitle:Delete this question?`,
      message: $localize`:@@questionDeleteText:“${question.question}:question:” is deleted with its choices and its media.`,
      action: $localize`:@@delete:Delete`,
    });
    if (!ok) {
      return;
    }
    this.api.deleteQuestion(String(question.id)).subscribe({
      next: () => {
        this.questions = this.questions.filter((q) => q.id !== question.id);
        this.notify.ok($localize`:@@questionDeleted:Question deleted`);
      },
      error: () => this.notify.error()
    });
  }

  async manageMedia(question: Question) {
    const ref = this.dialog.open(ManageMediaComponent, {
      width: '480px',
      data: question.media
        ? { ...question.media, listen_first: !!question.listen_first, progressive_image: !!question.progressive_image }
        : null
    });
    const result = await firstValueFrom(ref.afterClosed());
    if (!result) {
      return;
    }
    if (result.options) {
      this.api.updatingQuestionOptions(String(question.id), question.question, result.options).subscribe({
        next: (res: Question) => {
          question.listen_first = res.listen_first;
          question.progressive_image = res.progressive_image;
          this.notify.ok($localize`:@@mediaOptionsSaved:Options saved`);
        },
        error: () => this.notify.error()
      });
    } else if (result.erase && question.media) {
      this.api.removingMedia(String(question.media.id)).subscribe({
        next: () => {
          question.media = null;
          this.notify.ok($localize`:@@mediaRemoved:Media removed`);
        },
        error: () => this.notify.error()
      });
    } else if (result.base64 && result.fileName) {
      this.notify.ok($localize`:@@mediaSending:Sending the media…`);
      this.api.updatingQuestionMedia(String(question.id), question.question, result.base64, result.fileName).subscribe({
        next: (res: Question) => {
          question.media = res.media;
          this.notify.ok($localize`:@@mediaUpdated:Media updated`);
        },
        error: () => this.notify.error()
      });
    }
  }

  // Choices

  addChoice(question: Question) {
    const text = (this.newChoice[question.id] ?? '').trim();
    if (!text) {
      return;
    }
    this.newChoice[question.id] = '';
    this.api.addingChoice(String(question.id), text).subscribe({
      next: (created: Choice) => {
        question.choices.push({ id: created.id, choice: created.choice, is_correct: !!created.is_correct });
      },
      error: () => {
        this.newChoice[question.id] = text;
        this.notify.error();
      }
    });
  }

  toggleCorrect(choice: Choice) {
    const before = choice.is_correct;
    choice.is_correct = !before;
    this.api.isCorrectToggleChoice(String(choice.id), choice.choice, before).subscribe({
      error: () => {
        choice.is_correct = before;
        this.notify.error();
      }
    });
  }

  deleteChoice(question: Question, choice: Choice) {
    const index = question.choices.indexOf(choice);
    question.choices.splice(index, 1);
    this.api.deleteChoice(String(choice.id)).subscribe({
      error: () => {
        question.choices.splice(index, 0, choice);
        this.notify.error();
      }
    });
  }
}
