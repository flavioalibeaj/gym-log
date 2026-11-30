import type { Profile } from '@/features/profile/api';

export type WeightUnit = Profile['unit'];

export const KG_PER_LB = 0.45359237;

/** Weights are stored in kg (SPEC 2.4) and converted for display only. */
export function toDisplayWeight(kg: number, unit: WeightUnit) {
  return unit === 'kg' ? kg : kg / KG_PER_LB;
}

export function fromDisplayWeight(value: number, unit: WeightUnit) {
  return unit === 'kg' ? value : value * KG_PER_LB;
}

/** "82.5", "185" or "102.06": at most 2 decimals, no trailing zeros. */
export function formatWeight(kg: number, unit: WeightUnit) {
  const value = Math.round(toDisplayWeight(kg, unit) * 100) / 100;
  return String(value);
}
