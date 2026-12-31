import { Image } from 'expo-image';

// The Mumblo "m" (the app icon's letter, without the background).
// boyeo-kun now only appears in the mini game.
const MARK = require('../../assets/mark.png');
const RATIO = 790 / 1380;

export function Logo({ size = 96, dim = false }: { size?: number; dim?: boolean }) {
  return <Image source={MARK} style={{ width: size, height: size * RATIO, opacity: dim ? 0.55 : 1 }} contentFit="contain" accessibilityLabel="Mumblo" />;
}
