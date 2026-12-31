import type {
  GenderType,
  GovAlignmentBand,
  HouseType,
  IntegrityFilterOption,
  PillarKey,
  PoliticalSpectrum,
  SortOption,
} from '@/types/parliament';

const RANKING_STATE_KEY = 'cen_ranking_state_v1';
const RANKING_RESTORE_KEY = 'cen_ranking_restore_v1';

export type RankingYearFilter = 'mandato' | 2023 | 2024 | 2025 | 2026;

export interface SavedRankingState {
  search: string;
  casa: HouseType | 'todas';
  uf: string;
  partido: string;
  sexo: GenderType | 'todos';
  espectro: PoliticalSpectrum | 'todos';
  integridade: IntegrityFilterOption;
  minPillar: PillarKey | 'todos';
  govAlignmentBand?: GovAlignmentBand;
  selectedYear?: RankingYearFilter;
  showExcluded: boolean;
  showMoreFilters: boolean;
  sortBy: SortOption;
  page: number;
  scrollY: number;
}

export function saveRankingState(state: SavedRankingState): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(RANKING_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function markRankingRestore(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(RANKING_RESTORE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function consumeRankingStateIfRestoring(): SavedRankingState | null {
  if (typeof window === 'undefined') return null;
  try {
    const shouldRestore = window.sessionStorage.getItem(RANKING_RESTORE_KEY);
    if (shouldRestore !== '1') return null;
    window.sessionStorage.removeItem(RANKING_RESTORE_KEY);
    const raw = window.sessionStorage.getItem(RANKING_STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedRankingState;
  } catch {
    return null;
  }
}
