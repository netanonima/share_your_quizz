import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  input,
  output,
  signal,
} from '@angular/core';

const SHAPES = [
  'M12 3 22 20H2z', // triangle
  'M12 2 22 12 12 22 2 12z', // diamond
  'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', // circle
  'M4 4h16v16H4z', // square
];

/** The shape that goes with a choice position (always with its color). */
@Component({
  selector: 'g-shape',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    [attr.width]="size()"
    [attr.height]="size()"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path [attr.d]="path()" />
  </svg>`,
  styles: ':host{display:inline-flex;flex:none}',
})
export class ShapeComponent {
  readonly index = input.required<number>();
  readonly size = input(28);
  readonly path = computed(() => SHAPES[this.index() % SHAPES.length]);
}

/** Choice position → CSS class carrying its color (0..3, then again). */
export function choiceClass(index: number): string {
  return `g-choice-${index % 4}`;
}

/**
 * The host's single button. Hidden for 1.5 s after each click, so that a
 * double click never skips a step.
 */
@Component({
  selector: 'g-continue',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button
    type="button"
    class="g-btn"
    [style.opacity]="hidden() ? 0 : 1"
    [style.transform]="hidden() ? 'translateY(8px)' : 'none'"
    [style.pointer-events]="hidden() ? 'none' : 'auto'"
    [attr.aria-hidden]="hidden()"
    (click)="press()"
  >
    {{ label() }}
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  </button>`,
})
export class ContinueButtonComponent implements OnDestroy {
  readonly label = input.required<string>();
  readonly pressed = output<void>();
  readonly hidden = signal(false);
  private timer?: ReturnType<typeof setTimeout>;

  press(): void {
    if (this.hidden()) return;
    this.hidden.set(true);
    this.pressed.emit();
    this.timer = setTimeout(() => this.hidden.set(false), 1500);
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }
}

/** Rank as an ordinal number, split so the suffix can be set smaller. */
export function ordinal(rank: number, locale: string): { n: string; suffix: string } {
  const n = String(rank);
  switch (locale.slice(0, 2)) {
    case 'fr':
      return { n, suffix: rank === 1 ? 'er' : 'e' };
    case 'de':
      return { n, suffix: '.' };
    case 'it':
    case 'es':
      return { n, suffix: 'º' };
    default: {
      const tens = rank % 100;
      const last = rank % 10;
      const suffix =
        tens >= 11 && tens <= 13
          ? 'th'
          : last === 1
            ? 'st'
            : last === 2
              ? 'nd'
              : last === 3
                ? 'rd'
                : 'th';
      return { n, suffix };
    }
  }
}
