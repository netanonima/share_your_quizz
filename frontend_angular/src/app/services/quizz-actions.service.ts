import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api/api.service';
import { NotifyService } from './notify.service';
import { Quizz } from '../components/quizzes/quizz.interface';
import { PromptDialogComponent, PromptDialogData } from '../modal-dialogs/prompt/prompt-dialog.component';
import { ConfirmDialogComponent, ConfirmDialogData } from '../modal-dialogs/confirm/confirm-dialog.component';
import { ManageQuizzParamsComponent } from '../modal-dialogs/manage-quizz-params/manage-quizz-params.component';

/** What can be done to a quizz, from the list as from the editor. */
@Injectable({ providedIn: 'root' })
export class QuizzActionsService {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly notify = inject(NotifyService);
  private readonly router = inject(Router);

  prompt(data: PromptDialogData): Promise<string | undefined> {
    const ref = this.dialog.open(PromptDialogComponent, { data, width: '440px', autoFocus: 'first-tabbable' });
    return firstValueFrom(ref.afterClosed());
  }

  confirm(data: ConfirmDialogData): Promise<boolean> {
    const ref = this.dialog.open(ConfirmDialogComponent, { data, width: '420px' });
    return firstValueFrom(ref.afterClosed()).then((ok) => !!ok);
  }

  /** Asks for a name, creates the quizz and opens it. */
  async create(): Promise<void> {
    const name = await this.prompt({
      title: $localize`:@@quizzNewTitle:New quiz`,
      label: $localize`:@@quizzNameLabel:Name of the quiz`,
      placeholder: $localize`:@@quizzNamePlaceholder:e.g. 80s blind test`,
      action: $localize`:@@quizzCreate:Create`,
    });
    if (!name) {
      return;
    }
    try {
      const created = await firstValueFrom(this.api.addingQuizz(name));
      this.router.navigate(['/quizzes', created.id]);
    } catch {
      this.notify.error();
    }
  }

  /** Renames the quizz in place. */
  async rename(q: Quizz): Promise<void> {
    const name = await this.prompt({
      title: $localize`:@@quizzRenameTitle:Rename the quiz`,
      label: $localize`:@@quizzNameLabel:Name of the quiz`,
      value: q.quizz,
      action: $localize`:@@save:Save`,
    });
    if (!name || name === q.quizz) {
      return;
    }
    try {
      const res = await firstValueFrom(this.api.renamingQuizz(String(q.id), name));
      q.quizz = res.quizz;
      q.modified_on = res.modified_on;
    } catch {
      this.notify.error();
    }
  }

  async settings(q: Quizz): Promise<void> {
    const ref = this.dialog.open(ManageQuizzParamsComponent, {
      width: '440px',
      data: { shuffleQuestions: q.param_shuffle_questions, shuffleChoices: q.param_shuffle_choices },
    });
    const result = await firstValueFrom(ref.afterClosed());
    if (!result) {
      return;
    }
    try {
      const res = await firstValueFrom(
        this.api.updatingQuizzParams(String(q.id), result.shuffleQuestions, result.shuffleChoices)
      );
      q.param_shuffle_questions = res.param_shuffle_questions;
      q.param_shuffle_choices = res.param_shuffle_choices;
      q.modified_on = res.modified_on;
      this.notify.ok($localize`:@@settingsSaved:Settings saved`);
    } catch {
      this.notify.error();
    }
  }

  /** Returns true once the quizz is deleted. */
  async remove(q: Quizz): Promise<boolean> {
    const ok = await this.confirm({
      title: $localize`:@@quizzDeleteTitle:Delete “${q.quizz}:name:”?`,
      message: $localize`:@@quizzDeleteText:Its questions, media and leaderboards are deleted too. This cannot be undone.`,
      action: $localize`:@@delete:Delete`,
    });
    if (!ok) {
      return false;
    }
    try {
      await firstValueFrom(this.api.deleteQuizz(String(q.id)));
      this.notify.ok($localize`:@@quizzDeleted:Quiz deleted`);
      return true;
    } catch {
      this.notify.error();
      return false;
    }
  }

  /** Opens a game session and goes to the host screen. */
  async play(q: Quizz): Promise<void> {
    try {
      const session = await firstValueFrom(this.api.startSession(String(q.id)));
      this.router.navigate(['/host', session.id]);
    } catch {
      this.notify.error();
    }
  }
}
