// The few signs the icon font does not have, drawn as outlines of the same
// weight and with the same round joins as its own.
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

const PATHS = {
  // A Latin cross with rounded ends.
  cross: ['M10.8 2.5H13.2a1.3 1.3 0 0 1 1.3 1.3V8H18.7a1.3 1.3 0 0 1 1.3 1.3V11.7a1.3 1.3 0 0 1-1.3 1.3H14.5V20.2a1.3 1.3 0 0 1-1.3 1.3H10.8a1.3 1.3 0 0 1-1.3-1.3V13H5.3a1.3 1.3 0 0 1-1.3-1.3V9.3a1.3 1.3 0 0 1 1.3-1.3H9.5V3.8a1.3 1.3 0 0 1 1.3-1.3z'],
  // Three seams from the middle and one more beside each, a third of a turn apart.
  volleyball: ['M11.1 7.1a16.55 16.55 0 0 1 10.9 4', 'M12 12a12.6 12.6 0 0 1-8.7 5', 'M16.8 13.6a16.55 16.55 0 0 1-9 7.5', 'M20.7 17a12.8 12.8 0 0 0-8.7-5 13.3 13.3 0 0 1 0-10', 'M8.2 15.4a16.55 16.55 0 0 1-2-11.6'],
  // A notebook with its binding and a pen laid across the corner.
  notebook: ['M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4', 'M2 6h4', 'M2 10h4', 'M2 14h4', 'M2 18h4', 'M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z'],
};

export type DrawnName = keyof typeof PATHS;

export function isDrawn(name: string): name is DrawnName {
  return name in PATHS;
}

export function Drawn({ name, size, color }: { name: DrawnName; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      {name === 'volleyball' ? <Circle cx={12} cy={12} r={10} /> : null}
      {PATHS[name].map((d) => <Path key={d} d={d} />)}
    </Svg>
  );
}

// Two arrows going round between the corners of a square: what stood in one
// corner has been replaced by what stands in the other.
export function SwapArrows({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M19 4.5a8.5 8.5 0 0 1 8.5 8.5" />
      <Path d="M24.7 10.6l2.8 2.9 2.8-2.9" />
      <Path d="M13 27.5a8.5 8.5 0 0 1-8.5-8.5" />
      <Path d="M1.7 21.4l2.8-2.9 2.8 2.9" />
    </Svg>
  );
}
