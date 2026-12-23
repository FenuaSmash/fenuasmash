import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { roundName } from '../bracket';

export function BracketColumns({
  firstRoundMatches,
  matchHeight,
  renderMatch,
}: {
  firstRoundMatches: number;
  matchHeight: number;
  renderMatch: (round: number, index: number) => ReactNode;
}) {
  const { t } = useTranslation();
  const rounds = Math.log2(firstRoundMatches) + 1;
  const height = firstRoundMatches * (matchHeight + 16);

  return (
    <div className="flex gap-6">
      {Array.from({ length: rounds }, (_, round) => {
        const matches = firstRoundMatches / 2 ** round;
        return (
          <div key={round} className="w-64 shrink-0">
            <p className="text-sable-600 mb-2 text-xs font-medium tracking-wide uppercase">
              {roundName(t, matches)}
            </p>
            <div className="flex flex-col justify-around" style={{ height }}>
              {Array.from({ length: matches }, (_, index) => (
                <div key={index} style={{ minHeight: matchHeight }} className="flex items-center">
                  <div className="w-full">{renderMatch(round, index)}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
