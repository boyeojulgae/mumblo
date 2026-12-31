// Japanese / English. Strings are written in Japanese in the code and looked up in
// the English table; {name} style placeholders are filled from vars.

import { getLocales } from 'expo-localization';

import { EN } from './i18n.en';

export type Language = 'auto' | 'ja' | 'en';

let current: 'ja' | 'en' = 'ja';

export function deviceLanguage(): 'ja' | 'en' {
  try {
    return getLocales()[0]?.languageCode === 'ja' ? 'ja' : 'en';
  } catch {
    return 'ja';
  }
}

export function setLanguage(l: Language) {
  current = l === 'auto' ? deviceLanguage() : l;
}

export const lang = () => current;

export function t(ja: string, vars?: Record<string, string | number>) {
  // "word#where" picks a different English word for the same Japanese one.
  // Only a trailing "#lowercase" tag is taken off, so "#{n}" or "#ハッシュタグ" in a sentence stay.
  const plain = ja.replace(/#[a-z]+$/, '');
  let s = current === 'en' ? (EN[ja] ?? plain) : plain;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
