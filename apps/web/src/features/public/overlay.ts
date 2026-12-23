export const OVERLAY_THEMES = ['dark', 'light'] as const;
export const OVERLAY_POSITIONS = ['bottom-left', 'bottom-right', 'top-left', 'top-right'] as const;
export const OVERLAY_SCALES = [0.75, 1, 1.25, 1.5, 2] as const;
export const OVERLAY_STATUSES = ['WARMUP', 'IN_PROGRESS'];

export type OverlayTheme = (typeof OVERLAY_THEMES)[number];
export type OverlayPosition = (typeof OVERLAY_POSITIONS)[number];
export type OverlayOptions = { theme: OverlayTheme; position: OverlayPosition; scale: number };

export const DEFAULT_OVERLAY: OverlayOptions = { theme: 'dark', position: 'bottom-left', scale: 1 };

const MIN_SCALE = 0.5;
const MAX_SCALE = 3;

const pick = <T extends string>(values: readonly T[], value: string | null, fallback: T) =>
  values.find((v) => v === value) ?? fallback;

export function parseOverlayOptions(params: URLSearchParams): OverlayOptions {
  const scale = Number(params.get('scale'));
  return {
    theme: pick(OVERLAY_THEMES, params.get('theme'), DEFAULT_OVERLAY.theme),
    position: pick(OVERLAY_POSITIONS, params.get('position'), DEFAULT_OVERLAY.position),
    scale:
      Number.isFinite(scale) && scale > 0 ? Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)) : 1,
  };
}

export function overlayUrl(
  origin: string,
  tournamentId: string,
  courtNumber: number,
  options: OverlayOptions,
) {
  const params = new URLSearchParams();
  if (options.theme !== DEFAULT_OVERLAY.theme) params.set('theme', options.theme);
  if (options.position !== DEFAULT_OVERLAY.position) params.set('position', options.position);
  if (options.scale !== DEFAULT_OVERLAY.scale) params.set('scale', String(options.scale));
  const query = params.toString();
  return `${origin}/overlay/${tournamentId}/${courtNumber}${query ? `?${query}` : ''}`;
}

export const OVERLAY_POSITION_CLASSES: Record<OverlayPosition, string> = {
  'bottom-left': 'bottom-12 left-12 origin-bottom-left',
  'bottom-right': 'bottom-12 right-12 origin-bottom-right',
  'top-left': 'top-12 left-12 origin-top-left',
  'top-right': 'top-12 right-12 origin-top-right',
};

export const OVERLAY_THEME_CLASSES: Record<OverlayTheme, string> = {
  dark: 'bg-ocean-950/90 text-white ring-white/10',
  light: 'bg-white/95 text-sable-950 ring-sable-900/10',
};
