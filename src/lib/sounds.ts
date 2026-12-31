// Notification sounds for the in-app popup. Played in the "ambient" way:
// silent when the iPhone's ringer switch is off, and mixed with music instead of stopping it.
// Besides the built-in ones, a sound file picked from Files can be used ("custom").

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';

export type SoundName = 'off' | 'poko' | 'piko' | 'pipipi' | 'piroron' | 'don' | 'custom';

export const SOUNDS: { key: SoundName; label: string }[] = [
  { key: 'piko', label: 'ピコ' },
  { key: 'poko', label: 'ポコ' },
  { key: 'pipipi', label: 'ピピピッ' },
  { key: 'piroron', label: 'ピロロン' },
  { key: 'don', label: 'ドン' },
  { key: 'off', label: '鳴らさない' },
];

const FILES: Record<Exclude<SoundName, 'off' | 'custom'>, number> = {
  poko: require('../../assets/sounds/poko.wav'),
  piko: require('../../assets/sounds/piko.wav'),
  pipipi: require('../../assets/sounds/pipipi.wav'),
  piroron: require('../../assets/sounds/piroron.wav'),
  don: require('../../assets/sounds/don.wav'),
};

// Names saved by 0.9.2 and earlier
const OLD: Record<string, SoundName> = { pop: 'piko', chime: 'poko', bubble: 'pipipi', marimba: 'piroron', sparkle: 'don' };
export const normalizeSound = (v: string | undefined): SoundName =>
  v && (v in FILES || v === 'off' || v === 'custom') ? (v as SoundName) : (v && OLD[v]) || 'piko';

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_PLAY_MS = 5000; // a long song as a notification sound is cut off after this

let ready: Promise<void> | null = null;
const players = new Map<string, AudioPlayer>();
let stopTimer: ReturnType<typeof setTimeout> | null = null;

export function setupAudio() {
  ready ??= setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => {});
  return ready;
}

const soundDir = () => new Directory(Paths.document, 'sounds');

/** The imported sound file, if there is one */
export function customSoundFile(): File | null {
  try {
    const dir = soundDir();
    if (!dir.exists) return null;
    const f = dir.list().find((x): x is File => x instanceof File && x.name.startsWith('custom.'));
    return f ?? null;
  } catch {
    return null;
  }
}

export type ImportResult = { ok: true; name: string } | { ok: false; reason: 'cancel' | 'too-big' | 'unplayable' | 'failed' };

/** Lets the user pick an audio file from Files and keeps a copy in the app */
export async function importCustomSound(): Promise<ImportResult> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.[0]) return { ok: false, reason: 'cancel' };
  const a = res.assets[0];
  if (a.size && a.size > MAX_BYTES) return { ok: false, reason: 'too-big' };
  try {
    const src = new File(a.uri);
    if ((src.size ?? 0) > MAX_BYTES) return { ok: false, reason: 'too-big' };
    const ext = (a.name.match(/\.([A-Za-z0-9]{1,5})$/)?.[1] ?? 'm4a').toLowerCase();
    const dir = soundDir();
    if (!dir.exists) dir.create();
    for (const old of dir.list()) if (old instanceof File && old.name.startsWith('custom.')) old.delete();
    const dest = new File(dir, `custom.${ext}`);
    await src.copy(dest);
    // Forget the old player so the new file is loaded next time
    players.get('custom')?.remove();
    players.delete('custom');
    if (!(await canPlay(dest.uri))) {
      dest.delete();
      return { ok: false, reason: 'unplayable' };
    }
    return { ok: true, name: a.name };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

export function removeCustomSound() {
  players.get('custom')?.remove();
  players.delete('custom');
  customSoundFile()?.delete();
}

// Waits briefly for the file to load; files iOS can't decode never report a duration
async function canPlay(uri: string) {
  const p = createAudioPlayer({ uri });
  try {
    for (let i = 0; i < 20; i++) {
      if (p.isLoaded && p.duration > 0) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  } finally {
    p.remove();
  }
}

function makePlayer(name: Exclude<SoundName, 'off'>): AudioPlayer | null {
  if (name === 'custom') {
    const f = customSoundFile();
    return f ? createAudioPlayer({ uri: f.uri }) : null;
  }
  return createAudioPlayer(FILES[name]);
}

// Each call gets a number, so a sound asked for while an earlier one is still starting wins
let latest = 0;

export async function playSound(name: SoundName): Promise<void> {
  if (name === 'off') return;
  const mine = ++latest;
  await setupAudio();
  let p = players.get(name);
  if (!p) {
    const made = makePlayer(name);
    if (!made) return name === 'custom' ? playSound('piko') : undefined;
    p = made;
    players.set(name, p);
  }
  try {
    for (const [k, other] of players) if (k !== name && other.playing) other.pause();
    // Go back to the start first and wait for it: calling play() while the seek is still
    // going plays from the end of the last time and stops at once, so nothing is heard.
    p.pause();
    await p.seekTo(0);
    if (mine !== latest) return;
    p.play();
    if (stopTimer) clearTimeout(stopTimer);
    const playing = p;
    stopTimer = setTimeout(() => playing.pause(), MAX_PLAY_MS);
    // Last resort: if it never started (still at the start and not playing), use a fresh player.
    // Short sounds may already be over by now; those have moved on from 0 and are left alone.
    setTimeout(() => {
      if (mine !== latest || playing.playing || !playing.isLoaded || playing.currentTime > 0.02) return;
      playing.remove();
      players.delete(name);
      const fresh = makePlayer(name);
      if (!fresh) return;
      players.set(name, fresh);
      fresh.play();
    }, 250);
  } catch {}
}
