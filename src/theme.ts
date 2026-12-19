import { Platform, useColorScheme } from 'react-native';

type Pair = { fg: string; bg: string };

export interface Theme {
  dark: boolean;
  // The system background and the tint laid over its top.
  base: string;
  bg: [string, string, string];
  card: string;
  solid: string;
  edge: string;
  ink: string;
  ink2: string;
  ink3: string;
  line: string;
  accent: string;
  accentSoft: string;
  hero: [string, string];
  amber: [string, string];
  amberInk: string;
  track: string;
  bar: string;
  dim: string;
  shadow: string;
  cat: { g: Pair; m: Pair; h: Pair; t: Pair; p: Pair; o: Pair };
}

export type Cat = keyof Theme['cat'];

const light: Theme = {
  dark: false,
  base: '#f2f2f7',
  bg: ['rgba(74,88,216,0.34)', 'rgba(124,92,222,0.14)', 'rgba(124,92,222,0)'],
  card: 'rgba(255,255,255,0.88)',
  solid: '#ffffff',
  edge: 'rgba(255,255,255,0.95)',
  ink: '#14162b',
  ink2: '#555a76',
  ink3: '#8a8fa8',
  line: 'rgba(20,22,43,0.08)',
  accent: '#4a58d8',
  accentSoft: 'rgba(74,88,216,0.13)',
  hero: ['#4654d6', '#6a4fd6'],
  amber: ['#ffcf6b', '#f6a530'],
  amberInk: '#3d2700',
  track: 'rgba(20,22,43,0.07)',
  bar: 'rgba(255,255,255,0.94)',
  dim: 'rgba(20,22,43,0.34)',
  shadow: '#2e3468',
  cat: {
    g: { fg: '#b77700', bg: '#fdebc6' },
    m: { fg: '#1f6fde', bg: '#d8e7fd' },
    h: { fg: '#6d45d3', bg: '#e5dbfb' },
    t: { fg: '#d24a3b', bg: '#fbdad5' },
    p: { fg: '#0f8f82', bg: '#cfeeea' },
    o: { fg: '#c93d86', bg: '#f8d7e8' },
  },
};

const dark: Theme = {
  dark: true,
  base: '#000000',
  bg: ['rgba(84,96,232,0.5)', 'rgba(108,73,207,0.2)', 'rgba(108,73,207,0)'],
  card: 'rgba(255,255,255,0.065)',
  solid: '#1b1b2e',
  edge: 'rgba(255,255,255,0.09)',
  ink: '#f2f3fb',
  ink2: '#a9adc8',
  ink3: '#7c80a0',
  line: 'rgba(255,255,255,0.09)',
  accent: '#8c98ff',
  accentSoft: 'rgba(140,152,255,0.2)',
  hero: ['#3f4cc9', '#5d43c4'],
  amber: ['#ffcf6b', '#f6a530'],
  amberInk: '#3d2700',
  track: 'rgba(255,255,255,0.1)',
  bar: 'rgba(28,28,48,0.94)',
  dim: 'rgba(0,0,0,0.55)',
  shadow: '#000000',
  cat: {
    g: { fg: '#ffc65a', bg: 'rgba(255,198,90,0.17)' },
    m: { fg: '#74abff', bg: 'rgba(116,171,255,0.17)' },
    h: { fg: '#b294ff', bg: 'rgba(178,148,255,0.17)' },
    t: { fg: '#ff8b7e', bg: 'rgba(255,139,126,0.17)' },
    p: { fg: '#4fd6c6', bg: 'rgba(79,214,198,0.16)' },
    o: { fg: '#ff86bf', bg: 'rgba(255,134,191,0.16)' },
  },
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

// The system rounded face on iOS (SF Pro Rounded).
export const FONT = Platform.OS === 'ios' ? 'ui-rounded' : undefined;
