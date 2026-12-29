'use client';

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import {
  ADVANCED_IDEOLOGY_PROFILES,
  AXIS_MAX,
  AXIS_MIN,
  IDEOLOGY_AXES,
  IDEOLOGY_PRESETS,
  detectPreset,
} from '@/lib/scoring';
import { resolveActiveLegislatureState } from '@/lib/legislature';
import {
  fetchCongressListClient,
  getParliamentarians,
} from '@/services/parliamentApi';
import {
  ToastProvider,
  useToastActions,
} from '@/context/ToastContext';
import {
  AdvancedIdeologyPresetKey,
  CongressCatalogMeta,
  IdeologyAxis,
  IdeologyPresetKey,
  IdeologyProfile,
  Parliamentarian,
  SimpleIdeologyPresetKey,
  UserBillPosition,
  UserBillPositions,
} from '@/types/parliament';

const IDEOLOGY_STORAGE_KEY = 'congresso_em_numeros_ideology_v2';
const BILL_POSITIONS_STORAGE_KEY = 'congresso_em_numeros_bill_positions_v1';
const COMPARE_STORAGE_KEY = 'congresso_em_numeros_compare_v1';
const THEME_STORAGE_KEY = 'congresso_em_numeros_theme_v1';
const ROUTES_WITHOUT_FULL_CATALOG = new Set(['/', '/metodologia', '/governanca']);
export const MAX_COMPARE = 3;

export type ThemeMode = 'light' | 'dark';

interface AppContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  ignoreConvictions: boolean;
  setIgnoreConvictions: (value: boolean) => void;
  ideologyProfile: IdeologyProfile;
  activePreset: IdeologyPresetKey;
  applyPreset: (preset: SimpleIdeologyPresetKey) => void;
  applyAdvancedProfile: (preset: AdvancedIdeologyPresetKey) => void;
  updateAxis: (axis: IdeologyAxis, value: number) => void;
  setIdeologyProfile: (profile: IdeologyProfile) => void;
  userBillPositions: UserBillPositions;
  setBillPosition: (billId: string, position: UserBillPosition | null) => void;
  clearBillPositions: () => void;
  compareIds: string[];
  toggleCompare: (id: string) => void;
  setCompareIds: (ids: string[]) => void;
  clearCompare: () => void;
  isInCompare: (id: string) => boolean;
  isQuizOpen: boolean;
  openQuiz: () => void;
  closeQuiz: () => void;
  parliamentarians: Parliamentarian[];
  catalogMeta: CongressCatalogMeta | null;
  updatedAt: string | null;
  catalogLoading: boolean;
  catalogError: string | null;
  selectedLegislature: 57 | 58;
  availableLegislatures: (57 | 58)[];
  selectLegislature: (leg: 57 | 58) => Promise<void>;
  refreshCatalog: () => Promise<void>;
  showToast: (
    message: string,
    action?: { label: string; onClick: () => void }
  ) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

function isValidProfile(value: unknown): value is IdeologyProfile {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return IDEOLOGY_AXES.every(
    (axis) =>
      typeof candidate[axis] === 'number' &&
      candidate[axis] >= AXIS_MIN &&
      candidate[axis] <= AXIS_MAX
  );
}

function clampAxis(val: number): number {
  return Math.max(AXIS_MIN, Math.min(AXIS_MAX, Math.round(val)));
}

interface AppProviderProps {
  children: ReactNode;
  initialMeta?: CongressCatalogMeta | null;
  initialUpdatedAt?: string | null;
}

function AppProviderInner({
  children,
  initialMeta = null,
  initialUpdatedAt = null,
}: AppProviderProps) {
  const pathname = usePathname();
  const hasLoadedCatalogRef = useRef(false);
  const { showToast } = useToastActions();
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [ignoreConvictions, setIgnoreConvictions] = useState(false);
  const [ideologyProfile, setIdeologyProfileState] = useState<IdeologyProfile>(
    IDEOLOGY_PRESETS.centro
  );
  const [userBillPositions, setUserBillPositionsState] =
    useState<UserBillPositions>({});
  const [compareIds, setCompareIdsState] = useState<string[]>([]);
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [parliamentarians, setParliamentarians] = useState<Parliamentarian[]>(
    () => getParliamentarians()
  );
  const [catalogMeta, setCatalogMeta] = useState<CongressCatalogMeta | null>(
    initialMeta
  );
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    initialUpdatedAt ?? initialMeta?.syncedAt ?? null
  );
  const [catalogLoading, setCatalogLoading] = useState(
    () => !ROUTES_WITHOUT_FULL_CATALOG.has(pathname)
  );
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedLegislature, setSelectedLegislature] = useState<57 | 58>(
    () =>
      (initialMeta?.legislaturaAtual === 58
        ? 58
        : resolveActiveLegislatureState().activeLegislature) as 57 | 58
  );
  const [availableLegislatures, setAvailableLegislatures] = useState<
    (57 | 58)[]
  >(() =>
    initialMeta?.availableLegislatures?.length
      ? initialMeta.availableLegislatures
      : [57]
  );

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      const isDark = savedTheme === 'dark';
      setTheme(isDark ? 'dark' : 'light');
      document.documentElement.classList.toggle('dark', isDark);

      const savedProfile = window.localStorage.getItem(IDEOLOGY_STORAGE_KEY);
      if (savedProfile) {
        const parsed = JSON.parse(savedProfile);
        if (isValidProfile(parsed)) {
          setIdeologyProfileState(parsed);
        }
      }

      const savedBills = window.localStorage.getItem(
        BILL_POSITIONS_STORAGE_KEY
      );
      if (savedBills) {
        const parsed = JSON.parse(savedBills);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const clean: UserBillPositions = {};
          for (const [k, v] of Object.entries(
            parsed as Record<string, unknown>
          )) {
            if (v === 'SIM' || v === 'NAO') clean[k] = v;
          }
          setUserBillPositionsState(clean);
        }
      }

      const savedCompare = window.localStorage.getItem(COMPARE_STORAGE_KEY);
      if (savedCompare) {
        const parsed = JSON.parse(savedCompare);
        if (Array.isArray(parsed)) {
          setCompareIdsState(
            parsed
              .filter(
                (item): item is string =>
                  typeof item === 'string' && !item.includes('ilustrativo')
              )
              .slice(0, MAX_COMPARE)
          );
        }
      }
    } catch {
      // Ignora erros de acesso ao localStorage
    } finally {
      setHydrated(true);
    }
  }, []);

  const loadCatalog = useCallback(async (legislature?: 57 | 58) => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const { items, meta, updatedAt: snapUpdatedAt } =
        await fetchCongressListClient(legislature);
      if (Array.isArray(items) && items.length > 0) {
        hasLoadedCatalogRef.current = true;
        setParliamentarians(items);
        setCatalogMeta(meta);
        setUpdatedAt(snapUpdatedAt ?? meta.syncedAt ?? null);
        if (meta.legislaturaAtual === 57 || meta.legislaturaAtual === 58) {
          setSelectedLegislature(meta.legislaturaAtual);
        }
        if (
          Array.isArray(meta.availableLegislatures) &&
          meta.availableLegislatures.length > 0
        ) {
          setAvailableLegislatures(meta.availableLegislatures);
        }
      }
    } catch (err) {
      setCatalogError(
        err instanceof Error
          ? err.message
          : 'Exibindo base local de contingência.'
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const selectLegislature = useCallback(
    async (leg: 57 | 58) => {
      if (leg === selectedLegislature) return;
      setSelectedLegislature(leg);
      await loadCatalog(leg);
    },
    [selectedLegislature, loadCatalog]
  );

  useEffect(() => {
    if (ROUTES_WITHOUT_FULL_CATALOG.has(pathname)) return;
    if (hasLoadedCatalogRef.current) return;
    loadCatalog();
  }, [pathname, loadCatalog]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      document.documentElement.classList.toggle('dark', theme === 'dark');
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignora erros de armazenamento
    }
  }, [theme, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        IDEOLOGY_STORAGE_KEY,
        JSON.stringify(ideologyProfile)
      );
    } catch {
      // Ignora erros de armazenamento
    }
  }, [ideologyProfile, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        BILL_POSITIONS_STORAGE_KEY,
        JSON.stringify(userBillPositions)
      );
    } catch {
      // Ignora erros de armazenamento
    }
  }, [userBillPositions, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        COMPARE_STORAGE_KEY,
        JSON.stringify(compareIds)
      );
    } catch {
      // Ignora erros de armazenamento
    }
  }, [compareIds, hydrated]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const applyPreset = useCallback((preset: SimpleIdeologyPresetKey) => {
    setIdeologyProfileState({ ...IDEOLOGY_PRESETS[preset] });
  }, []);

  const applyAdvancedProfile = useCallback(
    (preset: AdvancedIdeologyPresetKey) => {
      const found = ADVANCED_IDEOLOGY_PROFILES.find(
        (item) => item.key === preset
      );
      if (found) {
        setIdeologyProfileState({ ...found.profile });
      }
    },
    []
  );

  const updateAxis = useCallback((axis: IdeologyAxis, value: number) => {
    setIdeologyProfileState((prev) => ({ ...prev, [axis]: clampAxis(value) }));
  }, []);

  const setIdeologyProfile = useCallback((profile: IdeologyProfile) => {
    setIdeologyProfileState({
      economia: clampAxis(profile.economia),
      tributacao: clampAxis(profile.tributacao),
      trabalho: clampAxis(profile.trabalho),
      costumes: clampAxis(profile.costumes),
      liberdades: clampAxis(profile.liberdades),
      meioAmbiente: clampAxis(profile.meioAmbiente),
      seguranca: clampAxis(profile.seguranca),
      soberania: clampAxis(profile.soberania),
    });
  }, []);

  const setBillPosition = useCallback(
    (billId: string, position: UserBillPosition | null) => {
      setUserBillPositionsState((prev) => {
        if (!position) {
          const next = { ...prev };
          delete next[billId];
          return next;
        }
        return { ...prev, [billId]: position };
      });
    },
    []
  );

  const clearBillPositions = useCallback(() => {
    setUserBillPositionsState({});
  }, []);

  const toggleCompare = useCallback(
    (id: string) => {
      const target = parliamentarians.find((item) => item.id === id);
      const label = target?.nome ?? 'Parlamentar';
      setCompareIdsState((prev) => {
        if (prev.includes(id)) {
          showToast(`${label} removido da comparação.`);
          return prev.filter((item) => item !== id);
        }
        if (prev.length >= MAX_COMPARE) {
          showToast(
            `Limite de ${MAX_COMPARE} parlamentares atingido no comparador.`
          );
          return prev;
        }
        showToast(`${label} adicionado à comparação (${prev.length + 1}/${MAX_COMPARE}).`);
        return [...prev, id];
      });
    },
    [parliamentarians, showToast]
  );

  const setCompareIds = useCallback((ids: string[]) => {
    const unique = Array.from(new Set(ids)).slice(0, MAX_COMPARE);
    setCompareIdsState(unique);
  }, []);

  const clearCompare = useCallback(() => {
    setCompareIdsState((prev) => {
      if (prev.length > 0) {
        const snapshot = [...prev];
        showToast('Lista de comparação limpa.', {
          label: 'Desfazer',
          onClick: () => setCompareIdsState(snapshot),
        });
      }
      return [];
    });
  }, [showToast]);

  const isInCompare = useCallback(
    (id: string) => compareIds.includes(id),
    [compareIds]
  );

  const openQuiz = useCallback(() => setIsQuizOpen(true), []);
  const closeQuiz = useCallback(() => setIsQuizOpen(false), []);

  const activePreset = useMemo(
    () => detectPreset(ideologyProfile),
    [ideologyProfile]
  );

  const refreshCatalog = useCallback(
    () => loadCatalog(selectedLegislature),
    [loadCatalog, selectedLegislature]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      toggleTheme,
      ignoreConvictions,
      setIgnoreConvictions,
      ideologyProfile,
      activePreset,
      applyPreset,
      applyAdvancedProfile,
      updateAxis,
      setIdeologyProfile,
      userBillPositions,
      setBillPosition,
      clearBillPositions,
      compareIds,
      toggleCompare,
      setCompareIds,
      clearCompare,
      isInCompare,
      isQuizOpen,
      openQuiz,
      closeQuiz,
      parliamentarians,
      catalogMeta,
      updatedAt,
      catalogLoading,
      catalogError,
      selectedLegislature,
      availableLegislatures,
      selectLegislature,
      refreshCatalog,
      showToast,
    }),
    [
      theme,
      toggleTheme,
      ignoreConvictions,
      ideologyProfile,
      activePreset,
      applyPreset,
      applyAdvancedProfile,
      updateAxis,
      setIdeologyProfile,
      userBillPositions,
      setBillPosition,
      clearBillPositions,
      compareIds,
      toggleCompare,
      setCompareIds,
      clearCompare,
      isInCompare,
      isQuizOpen,
      openQuiz,
      closeQuiz,
      parliamentarians,
      catalogMeta,
      updatedAt,
      catalogLoading,
      catalogError,
      selectedLegislature,
      availableLegislatures,
      selectLegislature,
      refreshCatalog,
      showToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function AppProvider({
  children,
  initialMeta = null,
  initialUpdatedAt = null,
}: AppProviderProps) {
  return (
    <ToastProvider>
      <AppProviderInner
        initialMeta={initialMeta}
        initialUpdatedAt={initialUpdatedAt}
      >
        {children}
      </AppProviderInner>
    </ToastProvider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext deve ser usado dentro de AppProvider.');
  }
  return ctx;
}
