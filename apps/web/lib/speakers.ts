import type { Character } from './types';

const COLORS = ['#0e6a63', '#b4532a', '#5b4bb7', '#a3278f', '#2a6fb4', '#7a7d12'];
export const NO_SPEAKER = '#9aa7b1';

/** Each character keeps one colour everywhere (line bar, dropdown dot, card edge). */
export function speakerColor(characters: Character[], id: string | null) {
  if (!id) return NO_SPEAKER;
  const i = characters.findIndex((c) => c.id === id);
  return i < 0 ? NO_SPEAKER : COLORS[i % COLORS.length];
}
