/** Look of the exported video. Positions are fractions (0..1) of the video frame. */
export interface StyleSettings {
  sub: { size: number; marginV: number; color: string };
  logo: { x: number; y: number; w: number };
  cover: { enabled: boolean; mode: 'blur' | 'box'; x: number; y: number; w: number; h: number };
}

export const DEFAULT_STYLE: StyleSettings = {
  sub: { size: 18, marginV: 28, color: '#ffffff' },
  logo: { x: 0.78, y: 0.04, w: 0.18 },
  cover: { enabled: false, mode: 'blur', x: 0.1, y: 0.82, w: 0.8, h: 0.14 },
};

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

/** Accepts anything, returns a complete, clamped style (safe to put into ffmpeg filters). */
export function cleanStyle(input: unknown): StyleSettings {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, any>;
  const d = DEFAULT_STYLE;
  const color = typeof o.sub?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.sub.color) ? o.sub.color : d.sub.color;
  return {
    sub: { size: num(o.sub?.size, 8, 48, d.sub.size), marginV: num(o.sub?.marginV, 0, 120, d.sub.marginV), color },
    logo: { x: num(o.logo?.x, 0, 1, d.logo.x), y: num(o.logo?.y, 0, 1, d.logo.y), w: num(o.logo?.w, 0.03, 0.8, d.logo.w) },
    cover: {
      enabled: o.cover?.enabled === true,
      mode: o.cover?.mode === 'box' ? 'box' : 'blur',
      x: num(o.cover?.x, 0, 1, d.cover.x), y: num(o.cover?.y, 0, 1, d.cover.y),
      w: num(o.cover?.w, 0.02, 1, d.cover.w), h: num(o.cover?.h, 0.02, 1, d.cover.h),
    },
  };
}

/** "#RRGGBB" -> ASS colour "&H00BBGGRR" */
export const assColor = (hex: string) => `&H00${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`.toUpperCase();
