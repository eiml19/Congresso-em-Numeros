import { Award, Gem } from 'lucide-react';
import { AwardTier, getAwardTier } from '@/lib/scoring';

interface AwardBadgeProps {
  score: number;
  excludedFromRanking?: boolean;
  integrityFactor: number;
  compact?: boolean;
  mandateNote?: boolean;
}

const AWARD_STYLES: Record<
  AwardTier,
  { label: string; shortLabel: string; classes: string; title: string }
> = {
  diamante: {
    label: 'Selo Diamante',
    shortLabel: 'Diamante',
    classes:
      'border-[#1A6B70]/55 bg-[#E0F2F4] text-[#0E4A50] dark:border-[#52B8BF]/55 dark:bg-[#1A6B70]/28 dark:text-[#8EE1E6]',
    title:
      'Selo Diamante (Desempenho + Integridade): Nota de Desempenho igual ou superior a 8,50 e sem condenação enquadrada.',
  },
  ouro: {
    label: 'Selo Ouro',
    shortLabel: 'Ouro',
    classes:
      'border-[#D9923B] bg-[#FDECC8] text-[#8A4B08] dark:border-[#E39652]/45 dark:bg-[#E39652]/14 dark:text-[#F0B27A]',
    title:
      'Selo Ouro (Desempenho + Integridade): Nota de Desempenho entre 8,00 e 8,49 e sem condenação enquadrada.',
  },
  prata: {
    label: 'Selo Prata',
    shortLabel: 'Prata',
    classes:
      'border-[#57606A]/35 bg-[#ECE7DC] text-[#1B2430] dark:border-[#94A3B8]/35 dark:bg-[#1D2A3A] dark:text-[#E8EDF2]',
    title:
      'Selo Prata (Desempenho + Integridade): Nota de Desempenho entre 7,50 e 7,99 e sem condenação enquadrada.',
  },
  bronze: {
    label: 'Selo Bronze',
    shortLabel: 'Bronze',
    classes:
      'border-[#A45622]/40 bg-[#C46D29]/8 text-[#7C3D12] dark:border-[#D6874A]/40 dark:bg-[#D6874A]/12 dark:text-[#E3A878]',
    title:
      'Selo Bronze (Desempenho + Integridade): Nota de Desempenho entre 7,00 e 7,49 e sem condenação enquadrada.',
  },
};

export function AwardBadge({
  score,
  excludedFromRanking = false,
  integrityFactor,
  compact = false,
  mandateNote = false,
}: AwardBadgeProps) {
  const tier = getAwardTier(score, excludedFromRanking, integrityFactor);
  if (!tier) return null;

  const style = AWARD_STYLES[tier];
  const Icon = tier === 'diamante' ? Gem : Award;
  const titleText = mandateNote
    ? `${style.title} Selo referente ao mandato completo 2023–2026.`
    : style.title;

  return (
    <span
      title={titleText}
      className={`inline-flex items-center gap-1 rounded-sm border font-medium whitespace-nowrap ${style.classes} ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs'
      }`}
    >
      <Icon
        aria-hidden="true"
        className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
      />
      <span>{compact ? style.shortLabel : style.label}</span>
    </span>
  );
}
