// Notification sounds for the in-app popup. Played in the "ambient" way:
// silent when the iPhone's ringer switch is off, and mixed with music instead of stopping it.

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export type SoundName = 'off' | 'pop' | 'chime' | 'bubble' | 'marimba' | 'sparkle';

export const SOUNDS: { key: SoundName; label: string }[] = [
  { key: 'pop', label: 'ぽこっ' },
  { key: 'chime', label: 'ちりん' },
  { key: 'bubble', label: 'ぷくっ' },
  { key: 'marimba', label: 'ころん' },
  { key: 'sparkle', label: 'きらり' },
  { key: 'off', label: '鳴らさない' },
];

const FILES: Record<Exclude<SoundName, 'off'>, number> = {
  pop: require('../../assets/sounds/pop.wav'),
  chime: require('../../assets/sounds/chime.wav'),
  bubble: require('../../assets/sounds/bubble.wav'),
  marimba: require('../../assets/sounds/marimba.wav'),
  sparkle: require('../../assets/sounds/sparkle.wav'),
};

let ready: Promise<void> | null = null;
const players = new Map<SoundName, AudioPlayer>();

function setup() {
  ready ??= setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false }).catch(() => {});
  return ready;
}

export async function playSound(name: SoundName) {
  if (name === 'off') return;
  await setup();
  let p = players.get(name);
  if (!p) {
    p = createAudioPlayer(FILES[name]);
    players.set(name, p);
  }
  try {
    p.seekTo(0);
    p.play();
  } catch {}
}
