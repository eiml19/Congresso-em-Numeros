import { AlertTriangle, Ban, Check } from 'lucide-react';
import { IntegrityFactor } from '@/types/parliament';

interface IntegrityBadgeProps {
  factor: IntegrityFactor;
  compact?: boolean;
  minimalClean?: boolean;
  processLabel?: string;
}

export function IntegrityBadge({
  factor,
  compact = false,
  minimalClean = false,
  processLabel,
}: IntegrityBadgeProps) {
  if (factor === 0.5) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-sm border border-[#B33A3A]/40 bg-[#FDF2F2] font-medium text-[#881337] dark:border-[#DF6A6A]/40 dark:bg-[#450A0A]/60 dark:text-[#DF6A6A] ${
          compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'
        }`}
        title="Condenação definitiva (trânsito em julgado): exibida separadamente da Nota de Desempenho e bloqueia Selos Diamante, Ouro, Prata e Bronze."
      >
        <Ban className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
        <span>
          Trânsito em julgado
          {processLabel ? ` · ${processLabel}` : ''}
        </span>
      </span>
    );
  }

  if (factor === 0.75) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-sm border border-[#B4761C]/40 bg-[#FFFBEB] font-medium text-[#92400E] dark:border-[#DF9F45]/40 dark:bg-[#451A03]/60 dark:text-[#FDE68A] ${
          compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'
        }`}
        title="Condenação em órgão colegiado (2.ª instância / Turma): exibida separadamente da Nota de Desempenho e bloqueia Selos Diamante, Ouro, Prata e Bronze."
      >
        <AlertTriangle
          className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
        />
        <span>
          2.ª instância
          {processLabel ? ` · ${processLabel}` : ''}
        </span>
      </span>
    );
  }

  if (minimalClean) {
    return (
      <span
        className="inline-flex items-center justify-center text-[#94A3B8] dark:text-[#57606A]"
        title="Sem condenação enquadrada — sem registro de condenação colegiada ou definitiva por crime contra a Administração Pública na base pública monitorada."
        aria-label="Sem condenação enquadrada"
      >
        <Check className="h-4 w-4" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[#57606A] dark:text-[#94A3B8] ${
        compact
          ? 'text-xs'
          : 'rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-2 py-1 text-xs dark:border-[#273649] dark:bg-[#151F2B]'
      }`}
      title="Sem registro de condenação colegiada ou definitiva por crime contra a Administração Pública na base pública monitorada."
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-[#1A6B70] dark:bg-[#3DA5AC]"
      />
      <span>Sem condenação enquadrada</span>
    </span>
  );
}
