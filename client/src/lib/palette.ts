import type { Gender } from '@familytree/shared';

export interface GenderColors {
  accent: string;
  tint: string;
  text: string;
}

export const GENDER_COLORS: Record<Gender, GenderColors> = {
  MALE: { accent: '#3b82f6', tint: '#dbeafe', text: '#1d4ed8' },
  FEMALE: { accent: '#ec4899', tint: '#fce7f3', text: '#be185d' },
  OTHER: { accent: '#8b5cf6', tint: '#ede9fe', text: '#6d28d9' },
  UNKNOWN: { accent: '#94a3b8', tint: '#f1f5f9', text: '#475569' },
};

export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
