import { Component, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

/** The backend accepts 50 MB of JSON; a file grows by a third in base64. */
const MAX_BYTES = 36 * 1024 * 1024;

export interface MediaDialogData {
  filename: string;
  extension: string;
  type?: string;
  listen_first?: boolean;
  progressive_image?: boolean;
}

/**
 * Adds, replaces or removes the media of a question, and sets its game options.
 * Closes with { base64, fileName }, { erase: true } or { options }.
 */
@Component({
  selector: 'app-manage-media',
  templateUrl: './manage-media.component.html',
  styleUrls: ['./manage-media.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ManageMediaComponent {
  readonly current = inject<MediaDialogData | null>(MAT_DIALOG_DATA, { optional: true });
  private readonly dialogRef = inject(MatDialogRef<ManageMediaComponent>);
  private readonly cdr = inject(ChangeDetectorRef);

  file: File | null = null;
  error = '';
  dragOver = false;
  reading = false;
  listenFirst = !!this.current?.listen_first;
  progressiveImage = !!this.current?.progressive_image;

  /** What the existing media is. */
  get mediaKind(): 'image' | 'sound' | null {
    const type = this.current?.type;
    if (type === 'image') return 'image';
    if (type === 'audio' || type === 'video') return 'sound';
    const ext = String(this.current?.extension ?? '').toLowerCase();
    if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image';
    if (['mp3', 'ogg', 'wav', 'm4a', 'mp4', 'webm'].includes(ext)) return 'sound';
    return null;
  }

  get kindIcon(): string {
    return mediaIcon(this.current?.type, this.current?.extension);
  }

  get kindLabel(): string {
    const type = this.current?.type ?? (this.mediaKind === 'image' ? 'image' : 'audio');
    if (type === 'image') return $localize`:@@mediaImage:Image`;
    if (type === 'video') return $localize`:@@mediaVideo:Video`;
    return $localize`:@@mediaSound:Sound`;
  }

  get fileIcon(): string {
    return mediaIcon(this.file?.type.split('/')[0]);
  }

  get fileSize(): string {
    const mb = (this.file?.size ?? 0) / 1024 / 1024;
    return mb < 1 ? `${Math.max(1, Math.round(mb * 1024))} KB` : `${mb.toFixed(1)} MB`;
  }

  fileChanged(event: Event) {
    const input = event.target as HTMLInputElement;
    this.pick(input.files?.[0] ?? null);
    input.value = '';
  }

  dropped(event: DragEvent) {
    event.preventDefault();
    this.dragOver = false;
    this.pick(event.dataTransfer?.files?.[0] ?? null);
  }

  private pick(file: File | null) {
    if (!file) {
      return;
    }
    this.error = '';
    if (!/^(image|audio|video)\//.test(file.type)) {
      this.error = $localize`:@@mediaWrongType:This file is not an image, a sound or a video.`;
      this.file = null;
      return;
    }
    if (file.size > MAX_BYTES) {
      this.error = $localize`:@@mediaTooBig:This file is too big (36 MB at most).`;
      this.file = null;
      return;
    }
    this.file = file;
  }

  upload() {
    const file = this.file;
    if (!file) {
      return;
    }
    this.reading = true;
    const reader = new FileReader();
    reader.onload = () => {
      this.dialogRef.close({ base64: String(reader.result), fileName: file.name });
    };
    reader.onerror = () => {
      this.reading = false;
      this.error = $localize`:@@mediaReadError:This file could not be read.`;
      this.cdr.markForCheck();
    };
    reader.readAsDataURL(file);
  }

  remove() {
    this.dialogRef.close({ erase: true });
  }

  submitOptions() {
    this.dialogRef.close({
      options: this.mediaKind === 'image'
        ? { progressive_image: this.progressiveImage }
        : { listen_first: this.listenFirst }
    });
  }
}

/** Material icon for a media type ('image', 'audio', 'video'). */
export function mediaIcon(type?: string, extension?: string): string {
  const t = type ?? ({ png: 'image', jpg: 'image', mp3: 'audio', mp4: 'video' } as Record<string, string>)[extension ?? ''];
  if (t === 'image') return 'image';
  if (t === 'video') return 'movie';
  return 'music_note';
}
