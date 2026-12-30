// Signing in to a Mastodon server with OAuth (authorization code flow).
//
// Each server needs Mumblo registered as an app first (POST /api/v1/apps).
// The registration is kept per server and redirect URI, because the redirect
// URI differs between Expo Go (exp://…) and the installed app (mumblo://…).

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { Client, type Account } from './mastodon';
import { lang, t } from './i18n';

export const SCOPES = 'read write follow admin:read';

type AppRegistration = { client_id: string; client_secret: string };

export function normalizeDomain(input: string) {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^@?[^@\s]+@/, '') // allow "@user@server"
    .replace(/\/.*$/, '');
}

async function registerApp(domain: string, redirectUri: string): Promise<AppRegistration> {
  const key = `mumblo.app.${domain}.${redirectUri}`;
  const cached = await AsyncStorage.getItem(key);
  if (cached) return JSON.parse(cached) as AppRegistration;

  const res = await fetch(`https://${domain}/api/v1/apps`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      client_name: 'Mumblo',
      redirect_uris: redirectUri,
      scopes: SCOPES,
      website: 'https://github.com/boyeojulgae/mumblo',
    }),
  });
  if (!res.ok) throw new Error(t('サーバーにアプリを登録できませんでした(HTTP {v0})', { v0: res.status }));
  const json = (await res.json()) as AppRegistration;
  const registration = { client_id: json.client_id, client_secret: json.client_secret };
  await AsyncStorage.setItem(key, JSON.stringify(registration));
  return registration;
}

export type SignInResult = { domain: string; token: string; account: Account };

export async function signIn(rawDomain: string): Promise<SignInResult | null> {
  const domain = normalizeDomain(rawDomain);
  if (!domain || !domain.includes('.')) throw new Error(t('サーバーのアドレスを入れてください(例: mastodon.social)'));

  const redirectUri = Linking.createURL('oauth');
  const app = await registerApp(domain, redirectUri);

  const authorizeUrl =
    `https://${domain}/oauth/authorize?` +
    new URLSearchParams({
      client_id: app.client_id,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPES,
      lang: lang(),
      // Always show the login form, so another account on the same server can sign in
      force_login: 'true',
    });

  // A fresh browser session without saved cookies, so the account already signed in isn't reused
  const result = await WebBrowser.openAuthSessionAsync(authorizeUrl, redirectUri, { preferEphemeralSession: true });
  if (result.type !== 'success') return null;

  const code = Linking.parse(result.url).queryParams?.code;
  if (typeof code !== 'string') throw new Error(t('サーバーから認可コードが返ってきませんでした'));

  const tokenRes = await fetch(`https://${domain}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      code,
      client_id: app.client_id,
      client_secret: app.client_secret,
      redirect_uri: redirectUri,
      scope: SCOPES,
    }),
  });
  if (!tokenRes.ok) throw new Error(t('ログインできませんでした(HTTP {v0})', { v0: tokenRes.status }));
  const { access_token: token } = (await tokenRes.json()) as { access_token: string };

  const account = await new Client(domain, token).verifyCredentials();
  return { domain, token, account };
}

export async function revokeToken(domain: string, token: string) {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const key = keys.find((k) => k.startsWith(`mumblo.app.${domain}.`));
    if (!key) return;
    const app = JSON.parse((await AsyncStorage.getItem(key)) ?? '{}') as AppRegistration;
    await fetch(`https://${domain}/oauth/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: app.client_id, client_secret: app.client_secret, token }),
    });
  } catch {
    // Signing out locally still works if the server can't be reached
  }
}
