import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Match } from '@/api/models';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { inputClass } from '@/components/ui/styles';

export function OfficialsForm({
  match,
  pending,
  onSubmit,
  onCancel,
}: {
  match: Match;
  pending: boolean;
  onSubmit: (officials: { umpire: string | null; serviceJudge: string | null }) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [umpire, setUmpire] = useState(match.umpire ?? '');
  const [serviceJudge, setServiceJudge] = useState(match.serviceJudge ?? '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ umpire: umpire.trim() || null, serviceJudge: serviceJudge.trim() || null });
  };

  return (
    <form
      onSubmit={submit}
      className="border-sable-200 bg-sable-50 space-y-2 rounded-md border p-3 text-left"
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label={t('matches.board.umpire')}>
          <input
            value={umpire}
            maxLength={100}
            autoFocus
            onChange={(e) => setUmpire(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label={t('matches.board.serviceJudge')}>
          <input
            value={serviceJudge}
            maxLength={100}
            onChange={(e) => setServiceJudge(e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="text-sable-600 text-sm hover:underline">
          {t('common.cancel')}
        </button>
        <Button type="submit" disabled={pending} className="px-3 py-1">
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}

export function OfficialsText({ match }: { match: Match }) {
  const { t } = useTranslation();
  const parts = [
    match.umpire && t('matches.board.umpireIs', { name: match.umpire }),
    match.serviceJudge && t('matches.board.serviceJudgeIs', { name: match.serviceJudge }),
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return <p className="text-sable-600 text-xs">{parts.join(' · ')}</p>;
}
