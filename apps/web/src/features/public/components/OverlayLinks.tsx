import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Court } from '@/api/models';
import { inputClass, secondaryButtonClass } from '@/components/ui/styles';
import {
  DEFAULT_OVERLAY,
  OVERLAY_POSITIONS,
  OVERLAY_SCALES,
  OVERLAY_THEMES,
  overlayUrl,
  type OverlayOptions,
  type OverlayPosition,
  type OverlayTheme,
} from '../overlay';

const COPIED_MS = 2000;

export function OverlayLinks({ tournamentId, courts }: { tournamentId: string; courts: Court[] }) {
  const { t } = useTranslation();
  const [options, setOptions] = useState<OverlayOptions>(DEFAULT_OVERLAY);
  const [copied, setCopied] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const copy = async (court: Court, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setFailed(false);
      setCopied(court.id);
      window.setTimeout(() => setCopied((id) => (id === court.id ? null : id)), COPIED_MS);
    } catch {
      setFailed(true);
    }
  };

  const select = `${inputClass} w-auto`;

  return (
    <section className="space-y-3 rounded-lg bg-white p-4 shadow-sm">
      <div>
        <h3 className="font-display text-base font-semibold">{t('public.overlay.title')}</h3>
        <p className="text-sable-600 text-sm">{t('public.overlay.hint')}</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="block text-sm">
          <span className="text-sable-800 font-medium">{t('public.overlay.theme')}</span>
          <select
            value={options.theme}
            onChange={(e) => setOptions({ ...options, theme: e.target.value as OverlayTheme })}
            className={select}
          >
            {OVERLAY_THEMES.map((theme) => (
              <option key={theme} value={theme}>
                {t(`public.overlay.themes.${theme}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-sable-800 font-medium">{t('public.overlay.position')}</span>
          <select
            value={options.position}
            onChange={(e) =>
              setOptions({ ...options, position: e.target.value as OverlayPosition })
            }
            className={select}
          >
            {OVERLAY_POSITIONS.map((position) => (
              <option key={position} value={position}>
                {t(`public.overlay.positions.${position}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-sable-800 font-medium">{t('public.overlay.scale')}</span>
          <select
            value={options.scale}
            onChange={(e) => setOptions({ ...options, scale: Number(e.target.value) })}
            className={select}
          >
            {OVERLAY_SCALES.map((scale) => (
              <option key={scale} value={scale}>
                {`${Math.round(scale * 100)} %`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className="divide-sable-100 divide-y">
        {courts.map((court) => {
          const url = overlayUrl(window.location.origin, tournamentId, court.number, options);
          return (
            <li key={court.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="w-24 shrink-0 text-sm font-medium">
                {t('courts.label', { number: court.number })}
              </span>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="text-lagon-700 min-w-0 flex-1 truncate font-mono text-xs hover:underline"
              >
                {url}
              </a>
              <button
                type="button"
                onClick={() => copy(court, url)}
                className={`${secondaryButtonClass} px-3 py-1`}
              >
                {copied === court.id ? t('public.overlay.copied') : t('public.overlay.copy')}
              </button>
            </li>
          );
        })}
      </ul>
      {failed && <p className="text-sm text-red-700">{t('public.overlay.copyFailed')}</p>}
      <p className="text-sable-600 text-xs">{t('public.overlay.obsHint')}</p>
    </section>
  );
}
