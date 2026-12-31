'use client';

import { useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Search,
} from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { formatPeriodLabel } from '@/lib/legislature';
import {
  formatCurrency,
  formatUpdatedAtPtBr,
  getHouseLabel,
} from '@/lib/scoring';
import { buildSpendingOverview } from '@/lib/spendingAnalytics';
import { buildOfficialParliamentarianLinks } from '@/lib/officialLinks';
import {
  downloadParliamentariansCsv,
  downloadParliamentariansJson,
} from '@/lib/exportData';
import type { SpendingInitialData } from '@/lib/snapshotServer';
import type { HouseType } from '@/types/parliament';

const SpendingYearlyChart = dynamic(
  () => import('@/components/charts/SpendingYearlyChart'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <div className="h-44 w-full animate-pulse rounded bg-[#ECE7DC] dark:bg-[#1D2A3A]" />
      </div>
    ),
  }
);

const SIGNALS_PAGE_SIZE = 15;

function formatCompactBrl(value: number): string {
  if (value >= 1_000_000_000) {
    return `R$ ${(value / 1_000_000_000).toFixed(2).replace('.', ',')} bi`;
  }
  if (value >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toFixed(1).replace('.', ',')} mi`;
  }
  if (value >= 1_000) {
    return `R$ ${Math.round(value / 1_000).toLocaleString('pt-BR')} mil`;
  }
  return formatCurrency(value);
}

interface SpendingPanelViewProps {
  initialData?: SpendingInitialData | null;
}

export function SpendingPanelView({
  initialData = null,
}: SpendingPanelViewProps) {
  const {
    parliamentarians,
    catalogMeta,
    updatedAt,
    theme,
    selectedLegislature,
    showToast,
  } = useAppContext();

  const [casa, setCasa] = useState<HouseType | 'todas'>('todas');
  const [uf, setUf] = useState('TODOS');
  const [partido, setPartido] = useState('TODOS');
  const [signalSearch, setSignalSearch] = useState('');
  const [page, setPage] = useState(1);

  const hasLiveCatalog = parliamentarians.length > 50;
  const effectiveMeta = catalogMeta ?? initialData?.meta ?? null;
  const effectiveUpdatedAt =
    updatedAt ?? initialData?.updatedAt ?? effectiveMeta?.syncedAt ?? undefined;

  const filterOptions = useMemo(() => {
    if (!hasLiveCatalog && initialData?.filterOptions) {
      return initialData.filterOptions;
    }
    const active = parliamentarians.filter(
      (p) => !p.id.startsWith('tse2026-') && !p.isHistorical
    );
    return {
      ufs: Array.from(new Set(active.map((p) => p.uf))).sort(),
      partidos: Array.from(new Set(active.map((p) => p.partido))).sort(),
    };
  }, [parliamentarians, hasLiveCatalog, initialData]);

  const overview = useMemo(() => {
    if (
      !hasLiveCatalog &&
      initialData?.overview &&
      casa === 'todas' &&
      uf === 'TODOS' &&
      partido === 'TODOS'
    ) {
      return initialData.overview;
    }
    return buildSpendingOverview(parliamentarians, { casa, uf, partido });
  }, [parliamentarians, hasLiveCatalog, initialData, casa, uf, partido]);

  const activeCasaLabel =
    casa === 'todas'
      ? 'Câmara e Senado'
      : casa === 'camara'
        ? 'Somente Câmara'
        : 'Somente Senado';

  const filteredCohort = useMemo(() => {
    return parliamentarians.filter((p) => {
      if (p.id.startsWith('tse2026-') || p.isHistorical) return false;
      if (casa !== 'todas' && p.casa !== casa) return false;
      if (uf !== 'TODOS' && p.uf !== uf) return false;
      if (partido !== 'TODOS' && p.partido !== partido) return false;
      return true;
    });
  }, [parliamentarians, casa, uf, partido]);

  const filteredSignals = useMemo(() => {
    const q = signalSearch
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (!q) return overview.statisticalSignals;
    return overview.statisticalSignals.filter((s) => {
      const hay = `${s.nome} ${s.partido} ${s.uf} ${s.topSupplierName ?? ''}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [overview.statisticalSignals, signalSearch]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredSignals.length / SIGNALS_PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * SIGNALS_PAGE_SIZE;
  const pageSignals = filteredSignals.slice(
    pageStart,
    pageStart + SIGNALS_PAGE_SIZE
  );

  const isDark = theme === 'dark';

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="space-y-3 border-b border-[#DDD6C7] pb-6 dark:border-[#273649]">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
          Painel Financeiro · CEAP, CEAPS e Emendas CGU ·{' '}
          {formatPeriodLabel(effectiveMeta)} · Atualizado em{' '}
          {formatUpdatedAtPtBr(effectiveUpdatedAt)}
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1A3A5C] sm:text-4xl dark:text-[#E8EDF2]">
          Painel Financeiro do Congresso
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[#57606A] sm:text-[15px] dark:text-[#94A3B8]">
          Visão consolidada das despesas parlamentares anuais ({' '}
          <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
            {overview.totalParlamentares} parlamentares em exercício
          </strong>
          ), composição por rubrica, emendas registradas na CGU e sinais
          estatísticos para investigação pública.
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-sm border border-[#DDD6C7] bg-[#F4F1EA]/70 px-3.5 py-2 font-mono text-[11px] text-[#57606A] dark:border-[#273649] dark:bg-[#0E151D]/60 dark:text-[#94A3B8]">
          <span>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Universo ativo:
            </strong>{' '}
            {overview.totalParlamentares} parlamentares ({activeCasaLabel}
            {uf !== 'TODOS' ? ` · UF ${uf}` : ''}
            {partido !== 'TODOS' ? ` · ${partido}` : ''})
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Período:
            </strong>{' '}
            {formatPeriodLabel(effectiveMeta)}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1B2430] dark:text-[#E8EDF2]">
              Data de corte:
            </strong>{' '}
            {formatUpdatedAtPtBr(effectiveUpdatedAt)}
          </span>
        </div>
        <p className="rounded-sm border border-[#DDD6C7] border-l-[3px] border-l-[#1A6B70] bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#57606A] dark:border-[#273649] dark:border-l-[#3DA5AC] dark:bg-[#151F2B] dark:text-[#94A3B8]">
          <strong>Escopo dos dados:</strong> este painel exibe a série anual
          consolidada (2023–2026), rubricas agregadas e concentração no maior
          fornecedor (CNPJ). O detalhamento mensal nota a nota fica disponível
          diretamente nos portais oficiais da Câmara e do Senado (links em cada
          linha).
        </p>
        <p className="rounded-sm border border-[#B4761C]/30 border-l-[3px] border-l-[#B4761C] bg-[#FFFBEB] px-3.5 py-2 text-xs text-[#78350F] dark:border-[#DF9F45]/30 dark:border-l-[#DF9F45] dark:bg-[#451A03]/40 dark:text-[#FDE68A]">
          <strong>Exercício de 2026 em fechamento:</strong> parlamentares
          possuem prazo regimental de até 90 dias para protocolar pedidos de
          reembolso, portanto os valores de 2026 estão sujeitos a lançamentos
          retroativos.
        </p>
      </section>

      {/* Filters & Export */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filtrar gastos por Casa"
            value={casa}
            onChange={(e) => {
              setCasa(e.target.value as HouseType | 'todas');
              setPage(1);
            }}
            className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-sm text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
          >
            <option value="todas">Câmara e Senado</option>
            <option value="camara">Câmara (CEAP)</option>
            <option value="senado">Senado (CEAPS)</option>
          </select>

          <select
            aria-label="Filtrar gastos por UF"
            value={uf}
            onChange={(e) => {
              setUf(e.target.value);
              setPage(1);
            }}
            className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-sm text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
          >
            <option value="TODOS">Todas as UFs</option>
            {filterOptions.ufs.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar gastos por Partido"
            value={partido}
            onChange={(e) => {
              setPartido(e.target.value);
              setPage(1);
            }}
            className="rounded border border-[#DDD6C7] bg-[#FAF8F3] px-3 py-1.5 text-sm text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
          >
            <option value="TODOS">Todos os Partidos</option>
            {filterOptions.partidos.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-[#57606A] dark:text-[#94A3B8]">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Exportar recorte:</span>
          </span>
          <button
            type="button"
            disabled={filteredCohort.length === 0}
            onClick={() => {
              downloadParliamentariansCsv(
                filteredCohort,
                `congresso-gastos-leg${selectedLegislature}.csv`
              );
              showToast(`${filteredCohort.length} registros exportados em CSV.`);
            }}
            className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1 font-medium text-[#1A6B70] hover:border-[#1A6B70] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#3DA5AC]"
          >
            CSV
          </button>
          <button
            type="button"
            disabled={filteredCohort.length === 0}
            onClick={() => {
              downloadParliamentariansJson(
                filteredCohort,
                `congresso-gastos-leg${selectedLegislature}.json`,
                { updatedAt, periodLabel: formatPeriodLabel(catalogMeta) }
              );
              showToast(`${filteredCohort.length} registros exportados em JSON.`);
            }}
            className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2.5 py-1 font-medium text-[#1B2430] hover:border-[#1A6B70] dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
          >
            JSON
          </button>
        </div>
      </section>

      {/* KPIs */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
          <p className="font-serif text-3xl font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
            {formatCompactBrl(overview.totalGastoMandato)}
          </p>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Acumulado no mandato (2023–2026)
          </p>
        </div>

        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
          <p className="font-serif text-3xl font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
            {formatCompactBrl(overview.totalGastoAnualizado)}
          </p>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Soma anualizada (R$/ano)
          </p>
        </div>

        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
          <p className="font-serif text-2xl font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
            {casa === 'senado'
              ? formatCompactBrl(overview.medianaSenado)
              : formatCompactBrl(overview.medianaCamara)}
          </p>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            {casa === 'todas'
              ? `Mediana anual · Senado: ${formatCompactBrl(overview.medianaSenado)}`
              : casa === 'camara'
                ? 'Mediana anual da Câmara'
                : 'Mediana anual do Senado'}
          </p>
        </div>

        <div className="rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-5 py-4 dark:border-[#273649] dark:bg-[#151F2B]">
          <p className="font-serif text-3xl font-semibold text-[#1A3A5C] tabular-nums dark:text-[#7DA6D2]">
            {overview.totalEmendas > 0
              ? formatCompactBrl(overview.totalEmendas)
              : '—'}
          </p>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Emendas (CGU)
            {overview.emendasPixPct !== null
              ? ` · ${overview.emendasPixPct.toString().replace('.', ',')}% Pix`
              : ''}
          </p>
        </div>
      </section>

      {/* Yearly Evolution + Top Categories */}
      <section className="grid grid-cols-1 gap-8 border-b border-[#DDD6C7] pb-8 lg:grid-cols-12 dark:border-[#273649]">
        <div className="lg:col-span-6">
          <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Evolução anual das cotas (2023–2026)
          </h2>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Totais anuais somados em R$ milhões por Casa legislativa.
          </p>
          <div className="mt-4 h-[290px] w-full rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-3 dark:border-[#273649] dark:bg-[#151F2B]">
            <SpendingYearlyChart data={overview.yearlyEvolution} isDark={isDark} />
          </div>
        </div>

        <div className="lg:col-span-6">
          <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Composição por rubrica
          </h2>
          <p className="mt-1 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Principais categorias agregadas no recorte selecionado.
          </p>
          <div className="mt-4 divide-y divide-[#DDD6C7] rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] dark:divide-[#273649] dark:border-[#273649] dark:bg-[#151F2B]">
            {overview.topCategories.length === 0 ? (
              <p className="p-4 text-xs text-[#57606A] dark:text-[#94A3B8]">
                Sem despesas detalhadas para este filtro.
              </p>
            ) : (
              overview.topCategories.map((cat) => (
                <div key={cat.categoria} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                        {cat.categoria}
                      </span>
                      {cat.altoRisco && (
                        <span className="shrink-0 font-mono text-[10px] font-semibold text-[#92400E] uppercase dark:text-[#FDE68A]">
                          Alto risco
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                      {formatCompactBrl(cat.valor)}{' '}
                      <span className="text-[#57606A] dark:text-[#94A3B8]">
                        ({cat.pct.toString().replace('.', ',')}%)
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-[3px] w-full bg-[#DDD6C7] dark:bg-[#273649]">
                    <div
                      className={
                        cat.altoRisco
                          ? 'h-full bg-[#B4761C] dark:bg-[#DF9F45]'
                          : 'h-full bg-[#1A6B70] dark:bg-[#3DA5AC]'
                      }
                      style={{ width: `${Math.min(100, cat.pct * 2.5)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Statistical Signals (Outliers) */}
      <section className="space-y-4">
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-sm border border-[#B4761C]/35 border-l-4 border-l-[#B4761C] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] dark:border-[#DF9F45]/35 dark:border-l-[#DF9F45] dark:bg-[#451A03]/50 dark:text-[#FDE68A]"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <p className="leading-relaxed">
            <strong>Sinais estatísticos para análise — não acusações:</strong> os
            registros abaixo atendem a pelo menos um limiar objetivo (gasto &gt;
            30% acima da mediana estadual, rubricas de alto risco ≥ 35%,
            concentração ≥ 40% em um único fornecedor ou glosas ≥ 2% na CEAP).
            Esses valores pedem análise contextual e{' '}
            <strong>não comprovam irregularidade, fraude ou desvio</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Sinais estatísticos no recorte ({filteredSignals.length})
          </h2>

          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#57606A]"
              />
              <input
                type="search"
                aria-label="Buscar parlamentar ou fornecedor"
                value={signalSearch}
                onChange={(e) => {
                  setSignalSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar nome, UF ou fornecedor..."
                className="w-full rounded border border-[#DDD6C7] bg-[#FAF8F3] py-1.5 pr-3 pl-8 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none sm:w-60 dark:border-[#273649] dark:bg-[#151F2B] dark:text-[#E8EDF2]"
              />
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-1.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
                <span className="font-mono">
                  {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Página anterior de sinais"
                  className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2 py-1 disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Próxima página de sinais"
                  className="cursor-pointer rounded border border-[#DDD6C7] bg-[#FAF8F3] px-2 py-1 disabled:opacity-40 dark:border-[#273649] dark:bg-[#151F2B]"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] md:block dark:border-[#273649] dark:bg-[#151F2B]">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead className="bg-[#E2EFEF] dark:bg-[#1D2A3A]">
              <tr className="border-b-2 border-[#1A6B70] text-[11px] font-semibold tracking-wider text-[#16324F] uppercase dark:border-[#273649] dark:text-[#94A3B8]">
                <th className="py-2.5 pr-3 pl-4">Parlamentar</th>
                <th className="px-3 py-2.5 text-right">Gasto/ano</th>
                <th className="px-3 py-2.5 text-right">Alto risco</th>
                <th className="px-3 py-2.5">Maior fornecedor</th>
                <th className="px-3 py-2.5">Sinais acionados</th>
                <th className="py-2.5 pr-4 pl-3 text-right">Fonte</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD6C7] dark:divide-[#273649]">
              {pageSignals.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-[#57606A] dark:text-[#94A3B8]"
                  >
                    Nenhum sinal estatístico acionado para os filtros atuais.
                  </td>
                </tr>
              ) : (
                pageSignals.map((s) => {
                  const link = buildOfficialParliamentarianLinks(
                    s.casa,
                    s.officialId
                  ).eficienciaGastos;
                  return (
                    <tr
                      key={s.id}
                      className="align-top hover:bg-[#F2EDE2] dark:hover:bg-[#1D2A3A]"
                    >
                      <td className="py-3 pr-3 pl-4">
                        <Link
                          href={`/parlamentar/${s.id}`}
                          className="font-semibold text-[#1B2430] hover:underline dark:text-[#E8EDF2]"
                        >
                          {s.nome}
                        </Link>
                        <div className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                          {s.partido}-{s.uf} · {getHouseLabel(s.casa)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                          {formatCurrency(s.gastoAnual)}
                        </div>
                        <div className="text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                          med. {formatCurrency(s.medianaEstado)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                        {s.percentualAltoRisco}%
                      </td>
                      <td className="max-w-[220px] px-3 py-3 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        {s.topSupplierName ? (
                          <>
                            <span className="line-clamp-2 font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                              {s.topSupplierName}
                            </span>
                            <span className="font-mono">
                              {s.topSupplierPct}% da cota
                            </span>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {s.reasons.map((r, i) => (
                            <span
                              key={i}
                              className="rounded-sm border border-[#B4761C]/30 bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-medium text-[#92400E] dark:border-[#DF9F45]/30 dark:bg-[#451A03]/50 dark:text-[#FDE68A]"
                            >
                              {r}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 pr-4 pl-3 text-right">
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${link.label} de ${s.nome} (abre em nova aba)`}
                          className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[#1A6B70] underline underline-offset-2 hover:text-[#145559] dark:text-[#3DA5AC]"
                        >
                          <span>{s.casa === 'camara' ? 'CEAP' : 'CEAPS'}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-[#DDD6C7] rounded-sm border border-[#D5CEC0] bg-[#FAF8F3] md:hidden dark:divide-[#273649] dark:border-[#273649] dark:bg-[#151F2B]">
          {pageSignals.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#57606A] dark:text-[#94A3B8]">
              Nenhum sinal estatístico acionado para os filtros atuais.
            </div>
          ) : (
            pageSignals.map((s) => {
              const link = buildOfficialParliamentarianLinks(
                s.casa,
                s.officialId
              ).eficienciaGastos;
              return (
                <article key={s.id} className="space-y-2.5 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/parlamentar/${s.id}`}
                        className="block truncate font-semibold text-[#1B2430] hover:underline dark:text-[#E8EDF2]"
                      >
                        {s.nome}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                        {s.partido}-{s.uf} · {getHouseLabel(s.casa)}
                      </p>
                    </div>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${link.label} de ${s.nome} (abre em nova aba)`}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-[#DDD6C7] bg-[#ECE7DC] px-2 py-1 text-[11px] font-medium text-[#1A6B70] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#3DA5AC]"
                    >
                      <span>{s.casa === 'camara' ? 'CEAP' : 'CEAPS'}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-sm bg-[#ECE7DC]/55 p-2.5 dark:bg-[#0E151D]/60">
                    <div>
                      <span className="block text-[10px] tracking-wide text-[#57606A] uppercase dark:text-[#94A3B8]">
                        Gasto/ano
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                        {formatCurrency(s.gastoAnual)}
                      </span>
                      <span className="block font-mono text-[10px] text-[#57606A] tabular-nums dark:text-[#94A3B8]">
                        med. {formatCurrency(s.medianaEstado)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] tracking-wide text-[#57606A] uppercase dark:text-[#94A3B8]">
                        Alto risco
                      </span>
                      <span className="font-mono text-xs font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                        {s.percentualAltoRisco}%
                      </span>
                      {s.topSupplierName && (
                        <span className="block truncate font-mono text-[10px] text-[#57606A] dark:text-[#94A3B8]">
                          1.º forn.: {s.topSupplierPct}%
                        </span>
                      )}
                    </div>
                  </div>

                  {s.topSupplierName && (
                    <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
                      <strong className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                        Maior fornecedor:
                      </strong>{' '}
                      {s.topSupplierName} ({s.topSupplierPct}%)
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1">
                    {s.reasons.map((r, i) => (
                      <span
                        key={i}
                        className="rounded-sm border border-[#B4761C]/30 bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-medium text-[#92400E] dark:border-[#DF9F45]/30 dark:bg-[#451A03]/50 dark:text-[#FDE68A]"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
