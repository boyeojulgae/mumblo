// Colours, following the design: one accent colour per account, and light
// and dark themes. Text in the accent colour is darkened (light theme) or
// lightened (dark theme) until it is readable.

// The 5 preset colours (the first two are the icon's); any other colour can be made with the RGB picker
export const ACCENTS = ['#0E7D7A', '#6364FF', '#C2417A', '#2F6FB5', '#C2410C'];
export const BUBBLE_COLORS = ['#E8664A', '#F2B544', '#3FB57A', '#3D8FD1', '#9B59D0'];

type RGB = [number, number, number];

const rgb = (hex: string): RGB => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
};
const toHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i] - v) * t) as RGB;
const luminance = (c: RGB) => {
  const f = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
};
const contrast = (a: RGB, b: RGB) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

export type Palette = ReturnType<typeof palette>;

export function palette(dark: boolean, accentHex: string) {
  // Neutral greys, not tinted by any account colour; the dark theme uses the icon's navy
  const base = dark
    ? { bg: '#0C101A', surface: '#141A26', raised: '#1E2533', text: '#E8ECF3', muted: '#98A1B3', line: '#1D2431', media: '#192030', chip: '#171D2A', chipLine: '#283142', track: '#252D3B' }
    : { bg: '#FFFFFF', surface: '#F5F6F8', raised: '#FFFFFF', text: '#15181E', muted: '#5F6672', line: '#EDEFF2', media: '#E9EBEF', chip: '#F3F4F6', chipLine: '#E1E4E9', track: '#E4E7EC' };
  const A = rgb(accentHex);
  const BG = rgb(base.bg);
  let text = A;
  let t = 0;
  const target: RGB = dark ? [255, 255, 255] : [0, 0, 0];
  while (contrast(text, BG) < 4.5 && t < 1) {
    t += 0.05;
    text = mix(A, target, t);
  }
  return {
    ...base,
    dark,
    accent: accentHex,
    accentText: toHex(text),
    onAccent: contrast(A, [255, 255, 255]) >= 3 ? '#FFFFFF' : '#101414',
    accentSoft: toHex(mix(A, BG, dark ? 0.78 : 0.86)),
    accentLine: toHex(mix(A, BG, 0.5)),
    warn: '#C2410C',
  };
}

// Pick a colour that no other account uses yet, so accounts are easy to tell apart
export function nextAccentColor(used: string[]) {
  return ACCENTS.find((c) => !used.includes(c)) ?? ACCENTS[used.length % ACCENTS.length];
}
