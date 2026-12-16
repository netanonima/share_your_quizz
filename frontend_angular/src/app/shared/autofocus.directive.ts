import { AfterViewInit, Directive, ElementRef, inject } from '@angular/core';

/** Focuses (and selects) a field as soon as it appears. */
@Directive({ selector: 'input[appAutofocus]' })
export class AutofocusDirective implements AfterViewInit {
  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef);

  ngAfterViewInit() {
    const input = this.el.nativeElement;
    input.focus();
    input.select();
  }
}
