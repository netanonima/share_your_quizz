import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class LanguageService {
  /** Each language is a separate build under /<lang>/: reload the same page in the other build. */
  changeLanguage(lang: string, path = '/') {
    window.location.href = `${window.location.origin}/${lang}${path}`;
  }
}
