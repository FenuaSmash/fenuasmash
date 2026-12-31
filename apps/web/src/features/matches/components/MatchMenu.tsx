import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DANGER_ACTIONS, type MatchAction, type MenuAnchor } from '../match-menu';

const MARGIN = 8;

export function MatchMenu({
  title,
  anchor,
  actions,
  onPick,
  onClose,
}: {
  title: string;
  anchor: MenuAnchor;
  actions: MatchAction[];
  onPick: (action: MatchAction) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(anchor);

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    const { width, height } = menu.getBoundingClientRect();
    setPosition({
      x: Math.max(MARGIN, Math.min(anchor.x, window.innerWidth - width - MARGIN)),
      y: Math.max(MARGIN, Math.min(anchor.y, window.innerHeight - height - MARGIN)),
    });
    menu.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus();
  }, [anchor]);

  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const close = () => onClose();
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [onClose]);

  const move = (step: number) => {
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(index + step + items.length) % items.length]?.focus();
  };

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={title}
      style={{ left: position.x, top: position.y }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          move(1);
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          move(-1);
        }
        if (e.key === 'Tab') onClose();
      }}
      className="border-sable-200 fixed z-50 w-64 rounded-lg border bg-white py-1 shadow-xl"
    >
      <p className="text-sable-500 truncate px-4 py-1.5 text-xs">{title}</p>
      {actions.length === 0 && (
        <p className="text-sable-500 px-4 py-2 text-sm">{t('matches.menu.none')}</p>
      )}
      {actions.map((action) => (
        <button
          key={action}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onPick(action);
          }}
          className={`hover:bg-sable-100 focus:bg-sable-100 block w-full px-4 py-2.5 text-left text-sm focus:outline-none ${
            DANGER_ACTIONS.includes(action) ? 'text-red-700' : 'text-sable-900'
          }`}
        >
          {t(`matches.menu.${action}`)}
        </button>
      ))}
    </div>
  );
}
