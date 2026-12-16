import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';

const BAR_COLORS = ['#e5484d', '#3e7bfa', '#f5b70a', '#22b07d'];
const BARS = 48;

function clock(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Audio of a question: an equalizer drawn from the real sound, with
 * pause / replay and a progress bar. The audio element asks for CORS so the
 * sound can be analysed (the media route answers with the app's origin).
 */
@Component({
  selector: 'g-audio',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas width="720" height="200" aria-hidden="true"></canvas>
    <audio
      #audio
      [src]="src()"
      crossorigin="anonymous"
      preload="auto"
      (timeupdate)="tick()"
      (play)="playing.set(true)"
      (pause)="playing.set(false)"
      (ended)="playing.set(false)"
      (loadedmetadata)="tick()"
    ></audio>
    <div class="controls">
      @if (blocked()) {
        <button type="button" class="big" (click)="play()" i18n-aria-label="@@gamePlay" aria-label="Play">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        </button>
      } @else {
        <button type="button" (click)="toggle()" [attr.aria-label]="playing() ? pauseLabel : playLabel">
          @if (playing()) {
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          } @else {
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          }
        </button>
      }
      <button type="button" (click)="replay()" i18n-aria-label="@@gameReplay" aria-label="Play again from the start">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></svg>
      </button>
      <div class="track" aria-hidden="true"><span [style.width.%]="progress()"></span></div>
      <span class="time">{{ time() }}</span>
    </div>
  `,
  styles: `
    :host { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; background: #10132a; }
    canvas { width: 90%; height: 200px; }
    .controls { width: 90%; display: flex; align-items: center; gap: 14px; }
    button { width: 44px; height: 44px; border: 0; border-radius: 12px; background: #1e2340; color: #f3f4fa; display: grid; place-items: center; cursor: pointer; flex: none; }
    button.big { width: 64px; height: 64px; border-radius: 50%; background: #8f7bff; color: #0b0d1a; }
    .track { flex: 1; height: 8px; border-radius: 4px; background: #262b47; overflow: hidden; }
    .track span { display: block; height: 100%; background: #8f7bff; }
    .time { font-size: 16px; color: #9aa0be; font-variant-numeric: tabular-nums; }
  `,
})
export class AudioPlayerComponent implements AfterViewInit, OnDestroy {
  readonly src = input.required<string>();
  readonly playing = signal(false);
  readonly blocked = signal(false);
  readonly progress = signal(0);
  readonly time = signal('0:00 / 0:00');
  readonly playLabel = $localize`:@@gamePlay:Play`;
  readonly pauseLabel = $localize`:@@gamePause:Pause`;

  private readonly audio = viewChild.required<ElementRef<HTMLAudioElement>>('audio');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private context?: AudioContext;
  private analyser?: AnalyserNode;
  private frame = 0;
  private data?: Uint8Array<ArrayBuffer>;

  constructor() {
    // A new question's sound: start it (the host just clicked, so the browser allows it).
    effect(() => {
      this.src();
      queueMicrotask(() => this.play());
    });
  }

  ngAfterViewInit(): void {
    this.draw();
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frame);
    this.audio().nativeElement.pause();
    void this.context?.close();
  }

  play(): void {
    const el = this.audio().nativeElement;
    this.connect();
    void this.context?.resume();
    el.play().then(
      () => this.blocked.set(false),
      () => this.blocked.set(true),
    );
  }

  toggle(): void {
    const el = this.audio().nativeElement;
    if (el.paused) this.play();
    else el.pause();
  }

  replay(): void {
    this.audio().nativeElement.currentTime = 0;
    this.play();
  }

  tick(): void {
    const el = this.audio().nativeElement;
    this.progress.set(el.duration ? (el.currentTime / el.duration) * 100 : 0);
    this.time.set(`${clock(el.currentTime)} / ${clock(el.duration)}`);
  }

  private connect(): void {
    if (this.context) return;
    try {
      this.context = new AudioContext();
      const source = this.context.createMediaElementSource(this.audio().nativeElement);
      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      source.connect(this.analyser);
      this.analyser.connect(this.context.destination);
      this.data = new Uint8Array(this.analyser.frequencyBinCount);
    } catch {
      // No Web Audio: the sound still plays, the bars just stay still.
    }
  }

  private draw(): void {
    const canvas = this.canvas().nativeElement;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const width = canvas.width;
    const height = canvas.height;
    const gap = 6;
    const barWidth = (width - gap * (BARS - 1)) / BARS;

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      if (this.analyser && this.data) this.analyser.getByteFrequencyData(this.data);
      for (let i = 0; i < BARS; i++) {
        // Spread the useful low/mid frequencies over the bars.
        const bin = this.data ? this.data[Math.floor((i / BARS) * this.data.length * 0.7)] : 0;
        const level = this.playing() ? 0.12 + (bin / 255) * 0.88 : 0.12;
        const h = Math.max(8, level * height);
        ctx.fillStyle = BAR_COLORS[Math.floor((i / BARS) * 4)];
        const x = i * (barWidth + gap);
        const r = Math.min(barWidth / 2, 6);
        ctx.beginPath();
        ctx.roundRect(x, height - h, barWidth, h, r);
        ctx.fill();
      }
      this.frame = requestAnimationFrame(render);
    };
    render();
  }
}

/**
 * Image that starts blurred and gets sharp in 20 s from the moment the
 * choices were shown (`sinceMs` = time already elapsed); null = sharp.
 */
@Component({
  selector: 'g-progressive-image',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img
    [src]="src()"
    alt=""
    [style.filter]="'blur(' + blur() + 'px)'"
    [style.transition]="transition()"
  />`,
  styles: `
    :host { width: 100%; height: 100%; display: block; overflow: hidden; }
    img { width: 100%; height: 100%; object-fit: contain; display: block; transform: scale(1.06); }
  `,
})
export class ProgressiveImageComponent implements OnDestroy {
  static readonly DURATION_MS = 20_000;
  static readonly MAX_BLUR = 28;

  readonly src = input.required<string>();
  /** Milliseconds since the choices were shown; null once the answer is shown. */
  readonly sinceMs = input<number | null>(null);
  readonly blur = signal(ProgressiveImageComponent.MAX_BLUR);
  readonly transition = signal('none');
  private timer?: ReturnType<typeof setTimeout>;
  private started = false;

  constructor() {
    effect(() => {
      const since = this.sinceMs();
      clearTimeout(this.timer);
      if (since === null) {
        // Answer time over: show it sharp.
        this.transition.set('filter 0.6s ease-out');
        this.blur.set(0);
        return;
      }
      if (this.started) return; // later states of the same question: keep going
      this.started = true;
      const { DURATION_MS, MAX_BLUR } = ProgressiveImageComponent;
      const remaining = Math.max(0, DURATION_MS - since);
      // Start where the image should be now, then clear it until the end.
      this.transition.set('none');
      this.blur.set((MAX_BLUR * remaining) / DURATION_MS);
      this.timer = setTimeout(() => {
        this.transition.set(`filter ${remaining}ms linear`);
        this.blur.set(0);
      }, 50);
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer);
  }
}
