'use client';

import { useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import { formatCurrency, formatScore } from '@/lib/scoring';
import type { StateRankingRow } from '@/lib/stateRankings';

type MapMetric = 'media' | 'gasto' | 'atuacao' | 'selos';

/**
 * Posições geográficas relativas das 27 UFs em uma grade compacta 8×8
 * (cartograma editorial sem necessidade de GeoJSON externo).
 */
const UF_GRID: ReadonlyArray<{ uf: string; row: number; col: number }> = [
  // Norte
  { uf: 'RR', row: 1, col: 3 },
  { uf: 'AP', row: 1, col: 5 },
  { uf: 'AM', row: 2, col: 2 },
  { uf: 'PA', row: 2, col: 4 },
  { uf: 'MA', row: 2, col: 5 },
  { uf: 'CE', row: 2, col: 6 },
  { uf: 'RN', row: 2, col: 7 },
  // Linha 3
  { uf: 'AC', row: 3, col: 1 },
  { uf: 'RO', row: 3, col: 2 },
  { uf: 'TO', row: 3, col: 4 },
  { uf: 'PI', row: 3, col: 5 },
  { uf: 'PE', row: 3, col: 6 },
  { uf: 'PB', row: 3, col: 7 },
  // Linha 4
  { uf: 'MT', row: 4, col: 3 },
  { uf: 'GO', row: 4, col: 4 },
  { uf: 'BA', row: 4, col: 5 },
  { uf: 'AL', row: 4, col: 7 },
  { uf: 'SE', row: 4, col: 6 },
  // Linha 5
  { uf: 'MS', row: 5, col: 3 },
  { uf: 'DF', row: 5, col: 4 },
  { uf: 'MG', row: 5, col: 5 },
  { uf: 'ES', row: 5, col: 6 },
  // Linha 6
  { uf: 'SP', row: 6, col: 4 },
  { uf: 'RJ', row: 6, col: 5 },
  // Linha 7
  { uf: 'PR', row: 7, col: 4 },
  { uf: 'SC', row: 7, col: 5 },
  // Linha 8
  { uf: 'RS', row: 8, col: 4 },
];

function getMetricValue(row: StateRankingRow, metric: MapMetric): number {
  switch (metric) {
    case 'media':
      return row.mediaObjetiva;
    case 'gasto':
      return row.gastoMedioAnual;
    case 'atuacao':
      return row.atuacaoMedia;
    case 'selos':
      return row.selosPct;
  }
}

function formatMetricShort(row: StateRankingRow, metric: MapMetric): string {
  switch (metric) {
    case 'media':
      return formatScore(row.mediaObjetiva);
    case 'gasto':
      return row.gastoMedioAnual > 0
        ? `${Math.round(row.gastoMedioAnual / 1000)}k`
        : '—';
    case 'atuacao':
      return formatScore(row.atuacaoMedia);
    case 'selos':
      return `${Math.round(row.selosPct)}%`;
  }
}

function getTileClasses(
  ratio: number,
  metric: MapMetric,
  isSelected: boolean
): string {
  const ring = isSelected
    ? 'ring-2 ring-[#1A3A5C] ring-offset-1 ring-offset-[#FAF8F3] dark:ring-[#E8EDF2] dark:ring-offset-[#151F2B]'
    : '';

  if (metric === 'gasto') {
    // Gasto menor = verde-petróleo suave; gasto maior = âmbar/vinho discreto
    if (ratio <= 0.35) {
      return `bg-[#1A6B70] text-white border-[#145559] ${ring}`;
    }
    if (ratio <= 0.65) {
      return `bg-[#CFE4E4] text-[#145357] border-[#9AC4C4] dark:bg-[#1D3E43] dark:text-[#A3D9DC] dark:border-[#2C5B62] ${ring}`;
    }
    return `bg-[#FDECC8] text-[#8A4B08] border-[#D9923B] dark:bg-[#451A03]/80 dark:text-[#FDE68A] dark:border-[#B4761C] ${ring}`;
  }

  // Métricas "maior = melhor" (Nota, Atuação, % Selos)
  if (ratio >= 0.67) {
    return `bg-[#1A6B70] text-white border-[#145559] dark:bg-[#2A8C92] dark:border-[#52B8BF] ${ring}`;
  }
  if (ratio >= 0.33) {
    return `bg-[#CFE4E4] text-[#145357] border-[#9AC4C4] dark:bg-[#1D3E43] dark:text-[#A3D9DC] dark:border-[#2C5B62] ${ring}`;
  }
  return `bg-[#ECE7DC] text-[#1B2430] border-[#D5CEC0] dark:bg-[#1D2A3A] dark:text-[#DDD6C7] dark:border-[#273649] ${ring}`;
}

interface BrazilPoliticalMapProps {
  rows: StateRankingRow[];
}

export function BrazilPoliticalMap({ rows }: BrazilPoliticalMapProps) {
  const [metric, setMetric] = useState<MapMetric>('media');
  const [selectedUf, setSelectedUf] = useState<string>(rows[0]?.uf ?? 'SP');

  const byUf = useMemo(() => {
    const map = new Map<string, StateRankingRow>();
    for (const r of rows) map.set(r.uf, r);
    return map;
  }, [rows]);

  const { minVal, maxVal } = useMemo(() => {
    if (rows.length === 0) return { minVal: 0, maxVal: 1 };
    const vals = rows.map((r) => getMetricValue(r, metric));
    return {
      minVal: Math.min(...vals),
      maxVal: Math.max(...vals),
    };
  }, [rows, metric]);

  const activeRow = byUf.get(selectedUf) ?? rows[0] ?? null;

  const metricLabels: Record<MapMetric, string> = {
    media: 'Nota média (0–10)',
    gasto: 'Gasto médio anual',
    atuacao: 'Atuação média',
    selos: '% com Selo',
  };

  return (
    <section
      aria-label="Mapa político por estado"
      className="space-y-4 rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] p-5 dark:border-[#273649] dark:bg-[#151F2B]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] font-semibold tracking-widest text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
            Exploração geográfica alternativa
          </p>
          <h2 className="mt-0.5 font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            Mapa político das 27 bancadas
          </h2>
          <p className="mt-0.5 text-xs text-[#57606A] dark:text-[#94A3B8]">
            Clique ou use o teclado em qualquer UF para inspecionar os dados.
            O mapa é uma forma exploratória — não uma classificação geográfica
            simplista.
          </p>
        </div>

        <div
          role="group"
          aria-label="Selecionar indicador do mapa"
          className="flex flex-wrap gap-1.5"
        >
          {(Object.keys(metricLabels) as MapMetric[]).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={metric === m}
              onClick={() => setMetric(m)}
              className={`cursor-pointer rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                metric === m
                  ? 'border-[#1A6B70] bg-[#1A6B70] text-white dark:border-[#3DA5AC] dark:bg-[#3DA5AC] dark:text-[#0E151D]'
                  : 'border-[#DDD6C7] bg-[#ECE7DC] text-[#57606A] hover:text-[#1B2430] dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#94A3B8] dark:hover:text-[#E8EDF2]'
              }`}
            >
              {metricLabels[m]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Cartograma 7×8 */}
        <div className="overflow-x-auto lg:col-span-7">
          <div className="mx-auto grid min-w-[340px] max-w-[440px] grid-cols-7 gap-1.5">
            {Array.from({ length: 8 }).map((_, rIdx) => {
              const rowNum = rIdx + 1;
              return Array.from({ length: 7 }).map((_, cIdx) => {
                const colNum = cIdx + 1;
                const cell = UF_GRID.find(
                  (g) => g.row === rowNum && g.col === colNum
                );
                if (!cell) {
                  return <div key={`${rowNum}-${colNum}`} className="h-12" />;
                }
                const data = byUf.get(cell.uf);
                if (!data) {
                  return (
                    <div
                      key={cell.uf}
                      aria-hidden="true"
                      className="flex h-12 flex-col items-center justify-center rounded-sm border border-dashed border-[#DDD6C7] text-[10px] text-[#A8A29E] dark:border-[#273649] dark:text-[#57606A]"
                    >
                      <span>{cell.uf}</span>
                      <span>—</span>
                    </div>
                  );
                }
                const val = getMetricValue(data, metric);
                const ratio =
                  maxVal > minVal ? (val - minVal) / (maxVal - minVal) : 0.5;
                const isSelected = activeRow?.uf === cell.uf;
                return (
                  <button
                    key={cell.uf}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${data.nome} (${data.uf}): ${metricLabels[metric]} ${formatMetricShort(data, metric)}`}
                    onClick={() => setSelectedUf(cell.uf)}
                    className={`flex h-12 cursor-pointer flex-col items-center justify-center rounded-sm border text-center transition-transform hover:scale-[1.03] ${getTileClasses(ratio, metric, isSelected)}`}
                  >
                    <span className="font-mono text-[11px] font-bold leading-none">
                      {cell.uf}
                    </span>
                    <span className="mt-1 font-mono text-[10px] leading-none tabular-nums opacity-95">
                      {formatMetricShort(data, metric)}
                    </span>
                  </button>
                );
              });
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
            {metric === 'gasto' ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#1A6B70]" />
                  Menor gasto médio
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#CFE4E4] border border-[#9AC4C4]" />
                  Intermediário
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#FDECC8] border border-[#D9923B]" />
                  Maior gasto médio
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#ECE7DC] border border-[#D5CEC0]" />
                  Menor faixa
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#CFE4E4] border border-[#9AC4C4]" />
                  Intermediária
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#1A6B70]" />
                  Maior faixa
                </span>
              </>
            )}
          </div>
        </div>

        {/* Painel de detalhes da UF selecionada */}
        <div className="lg:col-span-5">
          {activeRow ? (
            <div className="space-y-3 rounded-sm border border-[#DDD6C7] bg-[#F4F1EA]/70 p-4 dark:border-[#273649] dark:bg-[#0E151D]">
              <div className="flex items-baseline justify-between gap-2 border-b border-[#DDD6C7] pb-2 dark:border-[#273649]">
                <div>
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-[#1A6B70] uppercase dark:text-[#3DA5AC]">
                    {activeRow.regiao}
                  </span>
                  <h3 className="font-serif text-xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
                    {activeRow.nome} ({activeRow.uf})
                  </h3>
                </div>
                <span className="font-mono text-xs text-[#57606A] dark:text-[#94A3B8]">
                  {activeRow.elegiveis} eleg. ({activeRow.camaraCount}C ·{' '}
                  {activeRow.senadoCount}S)
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-[#57606A] dark:text-[#94A3B8]">
                    Nota média
                  </dt>
                  <dd className="font-serif text-xl font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                    {formatScore(activeRow.mediaObjetiva)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#57606A] dark:text-[#94A3B8]">
                    Mediana (P50)
                  </dt>
                  <dd className="font-serif text-xl font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                    {formatScore(activeRow.medianaObjetiva)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#57606A] dark:text-[#94A3B8]">
                    Gasto médio anual
                  </dt>
                  <dd className="font-mono text-sm font-semibold text-[#1B2430] tabular-nums dark:text-[#E8EDF2]">
                    {activeRow.gastoMedioAnual > 0
                      ? formatCurrency(activeRow.gastoMedioAnual)
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#57606A] dark:text-[#94A3B8]">
                    Selos de mérito
                  </dt>
                  <dd className="font-mono text-sm font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                    {activeRow.ouroCount}O · {activeRow.prataCount}P ·{' '}
                    {activeRow.bronzeCount}B ({activeRow.selosPct}%)
                  </dd>
                </div>
              </dl>

              {activeRow.melhorParlamentar && (
                <p className="border-t border-[#DDD6C7] pt-2.5 text-xs text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
                  Maior nota da bancada:{' '}
                  <Link
                    href={`/parlamentar/${activeRow.melhorParlamentar.id}`}
                    className="font-semibold text-[#1B2430] underline underline-offset-2 hover:text-[#1A6B70] dark:text-[#E8EDF2] dark:hover:text-[#3DA5AC]"
                  >
                    {activeRow.melhorParlamentar.nome}
                  </Link>{' '}
                  ({activeRow.melhorParlamentar.partido}) —{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {formatScore(activeRow.melhorParlamentar.nota)}
                  </span>
                </p>
              )}

              <Link
                href={`/ranking?uf=${activeRow.uf}`}
                className="inline-flex w-full items-center justify-center rounded bg-[#1A6B70] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#145559] dark:bg-[#3DA5AC] dark:text-[#0E151D] dark:hover:bg-[#52B8BF]"
              >
                Ver bancada completa de {activeRow.uf} →
              </Link>
            </div>
          ) : (
            <div className="rounded-sm border border-[#DDD6C7] p-4 text-xs text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
              Nenhum estado corresponde aos filtros atuais.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
