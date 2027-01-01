// Signed-in accounts and app settings, shared by every screen.
//
// Account details are kept in AsyncStorage; each access token is kept
// separately in the keychain (expo-secure-store).

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { revokeToken, signIn } from './auth';
import { setHapticsEnabled } from './haptics';
import { Client, type Feed } from './mastodon';
import { setCrashReporting } from './crash';
import { setLanguage, type Language } from './i18n';
import { normalizeSound, type SoundName } from './sounds';
import { nextAccentColor, palette, type Palette } from './theme';

export type SavedAccount = {
  key: string; // "<id>@<domain>"
  id: string;
  domain: string;
  acct: string;
  displayName: string;
  avatar: string;
  color: string;
};

export type Settings = {
  theme: 'auto' | 'light' | 'dark';
  composeSide: 'right' | 'left';
  accountSide: 'right' | 'left';
  defaultFeed: Feed;
  confirmMissingAlt: boolean;
  textSize: 'small' | 'normal' | 'large';
  sensitiveMedia: 'blur' | 'show';
  showBoosts: boolean;
  showReactions: boolean;
  autoRefresh: boolean;
  defaultVisibility: 'public' | 'unlisted' | 'private';
  inAppBanner: boolean;
  unreadDot: boolean;
  haptics: boolean;
  notifySound: SoundName;
  customSoundName: string;
  customColors: string[];
  syncReadPosition: boolean;
  expandSpoilers: boolean;
  postLanguage: string;
  // Whether the server's posting and reading defaults were copied in once
  serverPrefsLoaded: string[];
  faceIdLock: boolean;
  language: Language;
  crashReports: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  theme: 'auto',
  composeSide: 'right',
  accountSide: 'right',
  defaultFeed: 'home',
  confirmMissingAlt: true,
  textSize: 'normal',
  sensitiveMedia: 'blur',
  showBoosts: true,
  showReactions: true,
  autoRefresh: true,
  defaultVisibility: 'public',
  inAppBanner: true,
  unreadDot: true,
  haptics: true,
  notifySound: 'piko',
  customSoundName: '',
  customColors: [],
  syncReadPosition: true,
  expandSpoilers: false,
  postLanguage: '',
  serverPrefsLoaded: [],
  faceIdLock: false,
  language: 'auto',
  crashReports: true,
};

export const TEXT_SCALE: Record<Settings['textSize'], number> = { small: 0.9, normal: 1, large: 1.15 };

const ACCOUNTS_KEY = 'mumblo.accounts';
const CURRENT_KEY = 'mumblo.current';
const SETTINGS_KEY = 'mumblo.settings';
const tokenKey = (key: string) => `token_${key.replace(/[^A-Za-z0-9._-]/g, '_')}`;

type Store = {
  ready: boolean;
  accounts: SavedAccount[];
  current: SavedAccount | null;
  client: Client | null;
  settings: Settings;
  colors: Palette;
  addAccount: (domain: string) => Promise<boolean>;
  switchAccount: (key: string) => Promise<void>;
  removeAccount: (key: string) => Promise<void>;
  setAccountColor: (key: string, color: string) => Promise<void>;
  updateAccountInfo: (key: string, info: { displayName: string; avatar: string }) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
};

const StoreContext = createContext<Store | null>(null);

// Set only when the CI end-to-end test builds the app (never in a release build)
const TEST_DOMAIN = process.env.EXPO_PUBLIC_TEST_DOMAIN ?? '';
const TEST_TOKENS = (process.env.EXPO_PUBLIC_TEST_TOKENS ?? '').split(',').filter(Boolean);
export const IS_TEST_BUILD = TEST_TOKENS.length > 0;

// Unsigned simulator builds can't use the Keychain, so test tokens are also kept in memory
const testTokenByKey = new Map<string, string>();
export let testSignInError = '';

async function readToken(key: string) {
  return testTokenByKey.get(key) ?? (await SecureStore.getItemAsync(tokenKey(key)));
}

async function signInTestAccounts(): Promise<SavedAccount[]> {
  const list: SavedAccount[] = [];
  for (const token of TEST_TOKENS) {
    try {
      const a = await new Client(TEST_DOMAIN, token).verifyCredentials();
      const key = `${a.id}@${TEST_DOMAIN}`;
      testTokenByKey.set(key, token);
      await SecureStore.setItemAsync(tokenKey(key), token).catch(() => {});
      list.push({ key, id: a.id, domain: TEST_DOMAIN, acct: `${a.username}@${TEST_DOMAIN}`, displayName: a.display_name || a.username, avatar: a.avatar_static, color: nextAccentColor(list.map((x) => x.color)) });
    } catch (e) {
      testSignInError = e instanceof Error ? e.message : String(e);
    }
  }
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  return list;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [ready, setReady] = useState(false);
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  const [currentKey, setCurrentKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    (async () => {
      const [savedAccounts, savedCurrent, savedSettings] = await Promise.all([
        AsyncStorage.getItem(ACCOUNTS_KEY),
        AsyncStorage.getItem(CURRENT_KEY),
        AsyncStorage.getItem(SETTINGS_KEY),
      ]);
      // The old teal preset was redrawn to match the new icon
      let list: SavedAccount[] = (savedAccounts ? (JSON.parse(savedAccounts) as SavedAccount[]) : []).map((a) => (a.color === '#0E7C7B' ? { ...a, color: '#0E7D7A' } : a));
      // CI test builds only: sign in the test accounts from tokens given at build time
      if (!list.length && TEST_DOMAIN && TEST_TOKENS.length) list = await signInTestAccounts();
      const key = list.find((a) => a.key === savedCurrent)?.key ?? list[0]?.key ?? null;
      setAccounts(list);
      setCurrentKey(key);
      if (savedSettings) {
        const saved = { ...DEFAULT_SETTINGS, ...JSON.parse(savedSettings) } as Settings;
        setSettings({ ...saved, notifySound: normalizeSound(saved.notifySound) });
      }
      if (key) setToken(await readToken(key));
      setReady(true);
    })();
  }, []);

  const saveAccounts = useCallback(async (list: SavedAccount[]) => {
    setAccounts(list);
    await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
  }, []);

  const switchAccount = useCallback(async (key: string) => {
    const t = await readToken(key);
    setToken(t);
    setCurrentKey(key);
    await AsyncStorage.setItem(CURRENT_KEY, key);
  }, []);

  const addAccount = useCallback(
    async (domain: string) => {
      const result = await signIn(domain);
      if (!result) return false;
      const key = `${result.account.id}@${result.domain}`;
      const existing = accounts.find((a) => a.key === key);
      const account: SavedAccount = {
        key,
        id: result.account.id,
        domain: result.domain,
        acct: `${result.account.username}@${result.domain}`,
        displayName: result.account.display_name || result.account.username,
        avatar: result.account.avatar_static,
        color: existing?.color ?? nextAccentColor(accounts.map((a) => a.color)),
      };
      await SecureStore.setItemAsync(tokenKey(key), result.token);
      await saveAccounts([...accounts.filter((a) => a.key !== key), account]);
      await switchAccount(key);
      return true;
    },
    [accounts, saveAccounts, switchAccount],
  );

  const removeAccount = useCallback(
    async (key: string) => {
      const account = accounts.find((a) => a.key === key);
      const t = await SecureStore.getItemAsync(tokenKey(key));
      // Test builds keep the token alive on the server, since it lives in the repo's secrets
      if (account && t && !TEST_TOKENS.length) await revokeToken(account.domain, t);
      await SecureStore.deleteItemAsync(tokenKey(key));
      const rest = accounts.filter((a) => a.key !== key);
      await saveAccounts(rest);
      if (currentKey === key) {
        if (rest[0]) await switchAccount(rest[0].key);
        else {
          setCurrentKey(null);
          setToken(null);
          await AsyncStorage.removeItem(CURRENT_KEY);
        }
      }
    },
    [accounts, currentKey, saveAccounts, switchAccount],
  );

  const setAccountColor = useCallback(
    async (key: string, color: string) => {
      await saveAccounts(accounts.map((a) => (a.key === key ? { ...a, color } : a)));
    },
    [accounts, saveAccounts],
  );

  // After editing the profile: the name and picture shown in the account list
  const updateAccountInfo = useCallback(
    async (key: string, info: { displayName: string; avatar: string }) => {
      await saveAccounts(accounts.map((a) => (a.key === key ? { ...a, ...info } : a)));
    },
    [accounts, saveAccounts],
  );

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    },
    [settings],
  );

  useEffect(() => setHapticsEnabled(settings.haptics), [settings.haptics]);

  const current = accounts.find((a) => a.key === currentKey) ?? null;
  // The simulator check (CI only) has no account and reads public data from mastodon.social
  const client = useMemo(() => (current && token ? new Client(current.domain, token) : process.env.EXPO_PUBLIC_UI_TEST ? new Client('mastodon.social', '') : null), [current, token]);
  const dark = settings.theme === 'dark' || (settings.theme === 'auto' && scheme === 'dark');
  const colors = useMemo(() => palette(dark, current?.color ?? '#0E7D7A'), [dark, current?.color]);

  // Strings are looked up while rendering, so set the language before children render
  setLanguage(process.env.EXPO_PUBLIC_UI_TEST?.endsWith('-en') ? 'en' : settings.language);
  // The first time an account is used, copy its server-side defaults (set in the web interface):
  // post visibility and language, opening CWs, and showing sensitive media
  useEffect(() => {
    if (!ready || !client || !current || IS_TEST_BUILD || settings.serverPrefsLoaded.includes(current.key)) return;
    const first = settings.serverPrefsLoaded.length === 0;
    client
      .preferences()
      .then((p) => {
        const patch: Partial<Settings> = { serverPrefsLoaded: [...settings.serverPrefsLoaded, current.key] };
        // Only the first account sets the app-wide defaults, so adding another doesn't change them
        if (first) {
          const vis = p['posting:default:visibility'];
          if (vis === 'public' || vis === 'unlisted' || vis === 'private') patch.defaultVisibility = vis;
          if (typeof p['posting:default:language'] === 'string') patch.postLanguage = p['posting:default:language'] as string;
          if (p['reading:expand:spoilers'] === true) patch.expandSpoilers = true;
          if (p['reading:expand:media'] === 'show_all') patch.sensitiveMedia = 'show';
        }
        updateSettings(patch);
      })
      .catch(() => {});
  }, [ready, client, current?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Start or stop crash reports once the saved settings are in (and whenever the switch changes)
  useEffect(() => {
    if (ready) setCrashReporting(settings.crashReports, IS_TEST_BUILD || !!process.env.EXPO_PUBLIC_UI_TEST);
  }, [ready, settings.crashReports]);
  const value: Store = { ready, accounts, current, client, settings, colors, addAccount, switchAccount, removeAccount, setAccountColor, updateAccountInfo, updateSettings };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
