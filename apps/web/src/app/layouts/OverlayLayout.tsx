import { useEffect } from 'react';
import { Outlet } from 'react-router';

export function OverlayLayout() {
  useEffect(() => {
    const targets = [document.documentElement, document.body];
    const previous = targets.map((el) => el.style.background);
    targets.forEach((el) => (el.style.background = 'transparent'));
    return () => targets.forEach((el, i) => (el.style.background = previous[i]));
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <Outlet />
    </div>
  );
}
