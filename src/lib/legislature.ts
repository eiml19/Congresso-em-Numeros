import type { CongressCatalogMeta } from '@/types/parliament';

export const LEGISLATURE_57_YEARS = [2023, 2024, 2025, 2026] as const;
export const LEGISLATURE_58_START = '2027-02-01';
export const TRANSITION_GRACE_DAYS = 90;
export const LEGISLATURE_58_PROMOTION_DATE = '2027-05-02';

export interface LegislatureTransitionState {
  referenceDateIso: string;
  activeLegislature: 57 | 58;
  backgroundSyncLegislature: 57 | 58;
  isInGracePeriod: boolean;
  shouldPromoteNewLegislature: boolean;
  gracePeriodStart: string;
  gracePeriodEnd: string;
  gracePeriodEndPtBr: string;
  daysElapsedInNewLegislature: number;
  daysRemainingInGracePeriod: number;
  bannerMessage: string | null;
}

const MS_PER_DAY = 86_400_000;

function toUtcDateMidnightMs(input: Date | string): { ms: number; iso: string } {
  if (typeof input === 'string') {
    const m = input.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
      const year = Number(m[1]);
      const month = Number(m[2]);
      const day = Number(m[3]);
      return {
        ms: Date.UTC(year, month - 1, day),
        iso: `${m[1]}-${m[2]}-${m[3]}`,
      };
    }
    const parsed = new Date(input);
    const y = parsed.getUTCFullYear();
    const mo = parsed.getUTCMonth();
    const d = parsed.getUTCDate();
    return {
      ms: Date.UTC(y, mo, d),
      iso: `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    };
  }
  const y = input.getUTCFullYear();
  const mo = input.getUTCMonth();
  const d = input.getUTCDate();
  return {
    ms: Date.UTC(y, mo, d),
    iso: `${y}-${String(mo + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  };
}

function isoToPtBr(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export function resolveActiveLegislatureState(
  referenceDate: Date | string = new Date()
): LegislatureTransitionState {
  const ref = toUtcDateMidnightMs(referenceDate);
  const start = toUtcDateMidnightMs(LEGISLATURE_58_START);
  const promo = toUtcDateMidnightMs(LEGISLATURE_58_PROMOTION_DATE);
  const gracePeriodEndPtBr = isoToPtBr(LEGISLATURE_58_PROMOTION_DATE);

  if (ref.ms < start.ms) {
    return {
      referenceDateIso: ref.iso,
      activeLegislature: 57,
      backgroundSyncLegislature: 57,
      isInGracePeriod: false,
      shouldPromoteNewLegislature: false,
      gracePeriodStart: LEGISLATURE_58_START,
      gracePeriodEnd: LEGISLATURE_58_PROMOTION_DATE,
      gracePeriodEndPtBr,
      daysElapsedInNewLegislature: 0,
      daysRemainingInGracePeriod: TRANSITION_GRACE_DAYS,
      bannerMessage: null,
    };
  }

  const daysElapsed = Math.max(
    0,
    Math.round((ref.ms - start.ms) / MS_PER_DAY)
  );

  if (ref.ms < promo.ms) {
    const daysRemaining = Math.max(
      1,
      Math.round((promo.ms - ref.ms) / MS_PER_DAY)
    );
    return {
      referenceDateIso: ref.iso,
      activeLegislature: 57,
      backgroundSyncLegislature: 58,
      isInGracePeriod: true,
      shouldPromoteNewLegislature: false,
      gracePeriodStart: LEGISLATURE_58_START,
      gracePeriodEnd: LEGISLATURE_58_PROMOTION_DATE,
      gracePeriodEndPtBr,
      daysElapsedInNewLegislature: daysElapsed,
      daysRemainingInGracePeriod: daysRemaining,
      bannerMessage: `A 58ª Legislatura está nos primeiros ${TRANSITION_GRACE_DAYS} dias (período de maturação de dados). Exibindo automaticamente a base consolidada da 57ª Legislatura (2023–2026) até ${gracePeriodEndPtBr}.`,
    };
  }

  return {
    referenceDateIso: ref.iso,
    activeLegislature: 58,
    backgroundSyncLegislature: 58,
    isInGracePeriod: false,
    shouldPromoteNewLegislature: true,
    gracePeriodStart: LEGISLATURE_58_START,
    gracePeriodEnd: LEGISLATURE_58_PROMOTION_DATE,
    gracePeriodEndPtBr,
    daysElapsedInNewLegislature: daysElapsed,
    daysRemainingInGracePeriod: 0,
    bannerMessage: null,
  };
}

export function formatPeriodYearsShort(
  meta?: Pick<CongressCatalogMeta, 'spendingYear' | 'yearsIncluded'> | null
): string {
  if (meta?.yearsIncluded && meta.yearsIncluded.length > 1) {
    const first = meta.yearsIncluded[0];
    const last = meta.yearsIncluded[meta.yearsIncluded.length - 1];
    return `${first}–${last}`;
  }
  return String(meta?.spendingYear ?? 2026);
}

export function formatPeriodLabel(
  meta?: Pick<
    CongressCatalogMeta,
    'spendingYear' | 'yearsIncluded' | 'legislaturaAtual'
  > | null
): string {
  const leg = meta?.legislaturaAtual ?? 57;
  if (meta?.yearsIncluded && meta.yearsIncluded.length > 1) {
    const first = meta.yearsIncluded[0];
    const last = meta.yearsIncluded[meta.yearsIncluded.length - 1];
    return `Mandato ${first}–${last} (${leg}.ª Legislatura)`;
  }
  if (!meta) {
    return 'Mandato 2023–2026 (57.ª Legislatura)';
  }
  return `Base ${meta.spendingYear} (${leg}.ª Legislatura)`;
}
