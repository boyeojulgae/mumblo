import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

// boyeo-kun, facing front and smiling (the character in the app icon)
export function Boyeo({ size = 80, color = '#1F8A84', mumbling = false }: { size?: number; color?: string; mumbling?: boolean }) {
  const dark = '#0D4A47';
  return (
    <Svg width={size} height={size * (340 / 260)} viewBox="-130 -210 260 340">
      <Path d="M-46 -84 C-74 -124 -80 -160 -56 -190" fill="none" stroke={color} strokeWidth={28} strokeLinecap="round" />
      <Ellipse cx={-40} cy={106} rx={28} ry={16} fill={dark} />
      <Ellipse cx={40} cy={106} rx={28} ry={16} fill={dark} />
      <Circle cx={0} cy={0} r={112} fill={color} />
      <Circle cx={0} cy={-16} r={50} fill="#FFFFFF" />
      <Circle cx={0} cy={-16} r={29} fill="#F2B544" />
      <Circle cx={0} cy={-16} r={14} fill="#123B3A" />
      <Circle cx={10} cy={-27} r={6} fill="#FFFFFF" />
      <Ellipse cx={-64} cy={32} rx={16} ry={10} fill="#F4A79A" />
      <Ellipse cx={64} cy={32} rx={16} ry={10} fill="#F4A79A" />
      {mumbling ? (
        <Path d="M-27 52 q9 -10 18 0 t18 0 t18 0" fill="none" stroke={dark} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <Path d="M-24 50 q24 24 48 0" fill="none" stroke={dark} strokeWidth={9} strokeLinecap="round" />
      )}
    </Svg>
  );
}
