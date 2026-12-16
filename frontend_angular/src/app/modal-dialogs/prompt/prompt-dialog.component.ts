import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { FormControl, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

export interface PromptDialogData {
  title: string;
  label: string;
  action: string;
  value?: string;
  placeholder?: string;
  hint?: string;
}

/** Asks for one line of text (a name). Closes with the trimmed text, or nothing. */
@Component({
  selector: 'app-prompt-dialog',
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <form (ngSubmit)="submit()">
      <mat-dialog-content>
        @if (data.hint) {
          <p class="dlg-hint">{{ data.hint }}</p>
        }
        <mat-form-field class="dlg-field">
          <mat-label>{{ data.label }}</mat-label>
          <input matInput [formControl]="value" [placeholder]="data.placeholder ?? ''" maxlength="80" autocomplete="off">
          <mat-hint align="end">{{ value.value?.length ?? 0 }}/80</mat-hint>
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton="text" type="button" mat-dialog-close i18n="@@cancel">Cancel</button>
        <button matButton="filled" type="submit" [disabled]="!valid()">{{ data.action }}</button>
      </mat-dialog-actions>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class PromptDialogComponent {
  readonly data = inject<PromptDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PromptDialogComponent>);
  readonly value = new FormControl(this.data.value ?? '', [Validators.required, Validators.maxLength(80)]);

  valid(): boolean {
    return !!this.value.value?.trim() && this.value.valid;
  }

  submit() {
    if (this.valid()) {
      this.ref.close(this.value.value!.trim());
    }
  }
}
