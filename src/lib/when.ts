import { lang } from './i18n';

// "1/2(土) 10:00" style, for scheduled posts
export function formatWhen(d: Date) {
  return d.toLocaleString(lang() === 'ja' ? 'ja-JP' : 'en-US', { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
}
