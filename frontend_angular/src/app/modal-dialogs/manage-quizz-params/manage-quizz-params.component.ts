import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormControl } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

@Component({
  selector: 'app-manage-quizz-params',
  templateUrl: './manage-quizz-params.component.html',
  styleUrls: ['./manage-quizz-params.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ManageQuizzParamsComponent {
  private readonly data = inject<{ shuffleQuestions?: boolean; shuffleChoices?: boolean } | null>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ManageQuizzParamsComponent>);
  readonly shuffleQuestions = new FormControl(!!this.data?.shuffleQuestions);
  readonly shuffleChoices = new FormControl(!!this.data?.shuffleChoices);

  submitValue() {
    this.dialogRef.close({
      shuffleQuestions: !!this.shuffleQuestions.value,
      shuffleChoices: !!this.shuffleChoices.value
    });
  }
}
