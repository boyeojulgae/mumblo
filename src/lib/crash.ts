// Crash reports through Sentry, only when the setting "Report crashes automatically" is on.
// Reports carry where it broke and the app/iOS version and device, never account details,
// tokens, post text or the IP address.

import * as Sentry from '@sentry/react-native';

const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';
let started = false;
let allowed = false;

// Anything that looks like a token or a signed-in URL is cut out before a report leaves
const SECRET = /(access_token|token|code|Bearer)[=: ]+[A-Za-z0-9._~+/-]+/gi;
const scrub = (s?: string) => s?.replace(SECRET, '$1=[removed]');

export function setCrashReporting(on: boolean, testBuild: boolean) {
  allowed = on && !!DSN && !testBuild;
  if (!allowed) {
    if (started) Sentry.close();
    started = false;
    return;
  }
  if (started) return;
  started = true;
  Sentry.init({
    dsn: DSN,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    attachScreenshot: false,
    attachViewHierarchy: false,
    beforeBreadcrumb(b) {
      // Network calls show which server you use and can carry tokens: leave them out
      if (b.category === 'xhr' || b.category === 'fetch') return null;
      if (b.message) b.message = scrub(b.message);
      return b;
    },
    beforeSend(event) {
      if (!allowed) return null;
      delete event.user;
      delete event.request;
      delete event.server_name;
      if (event.message) event.message = scrub(event.message);
      for (const ex of event.exception?.values ?? []) ex.value = scrub(ex.value);
      return event;
    },
  });
}

// From Settings (long-press the version): proves reports arrive. False when reporting is off.
export function sendTestError() {
  if (!allowed) return false;
  Sentry.captureException(new Error('Mumblo test error (sent from Settings)'));
  return true;
}
