import { Outlet } from 'react-router';
import { LanguageSelect } from '@/components/ui/LanguageSelect';

export function PublicLayout() {
  return (
    <div className="bg-sable-50 min-h-screen">
      <header className="border-sable-200 border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-2">
          <span className="font-display font-semibold">
            FenuaSmash <span className="text-lagon-600">· Live</span>
          </span>
          <div className="w-32">
            <LanguageSelect selectClassName="w-full rounded-md border border-sable-200 bg-white px-2 py-1 text-sm" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4">
        <Outlet />
      </main>
    </div>
  );
}
