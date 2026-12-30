import Svg, { Path } from 'react-native-svg';

// "Opens outside Mumblo" mark: a box with an arrow leaving its corner
export function ExternalIcon({ color, size = 16 }: { color: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 1.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M11.25 5.25H7.5a2.25 2.25 0 0 0-2.25 2.25v9a2.25 2.25 0 0 0 2.25 2.25h9a2.25 2.25 0 0 0 2.25-2.25v-3.75" {...p} />
      <Path d="M15 4.5h4.5V9M19.5 4.5L12 12" {...p} />
    </Svg>
  );
}
