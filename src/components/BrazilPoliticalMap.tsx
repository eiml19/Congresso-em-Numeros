'use client';

import { KeyboardEvent, useMemo, useState } from 'react';
import { Link } from 'next-view-transitions';
import brazilMap from '@svg-maps/brazil';
import { useAppContext } from '@/context/AppContext';
import { formatCurrency, formatScore } from '@/lib/scoring';
import type { StateRankingRow } from '@/lib/stateRankings';

type MapMetric = 'media' | 'gasto' | 'atuacao' | 'selos';

interface LabelPos {
  x: number;
  y: number;
}

interface CalloutDef {
  anchorX: number;
  anchorY: number;
  pillX: number;
  pillY: number;
}

/**
 * Centros visuais calibrados sobre o viewBox 0 0 613 639 do @svg-maps/brazil.
 */
const INTERIOR_LABELS: Record<string, LabelPos> = {
  AC: { x: 58, y: 224 },
  AM: { x: 145, y: 146 },
  AP: { x: 339, y: 62 },
  BA: { x: 496, y: 296 },
  CE: { x: 541, y: 164 },
  GO: { x: 370, y: 348 },
  MA: { x: 444, y: 160 },
  MG: { x: 446, y: 376 },
  MS: { x: 304, y: 410 },
  MT: { x: 282, y: 281 },
  PA: { x: 326, y: 152 },
  PI: { x: 484, y: 202 },
  PR: { x: 354, y: 477 },
  RO: { x: 168, y: 251 },
  RR: { x: 194, y: 58 },
  RS: { x: 320, y: 572 },
  SC: { x: 368, y: 525 },
  SP: { x: 390, y: 444 },
  TO: { x: 402, y: 240 },
};

const DF_CENTER = { x: 409, y: 330 };

/**
 * Callouts com linha guia para os estados litorâneos pequenos (margem direita do viewBox 0 0 700 639).
 */
const COASTAL_CALLOUTS: Record<string, CalloutDef> = {
  RN: { anchorX: 586, anchorY: 174, pillX: 642, pillY: 148 },
  PB: { anchorX: 594, anchorY: 193, pillX: 642, pillY: 180 },
  PE: { anchorX: 590, anchorY: 213, pillX: 642, pillY: 212 },
  AL: { anchorX: 588, anchorY: 232, pillX: 642, pillY: 244 },
  SE: { anchorX: 576, anchorY: 249, pillX: 642, pillY: 276 },
  ES: { anchorX: 525, anchorY: 392, pillX: 642, pillY: 382 },
  RJ: { anchorX: 498, anchorY: 434, pillX: 642, pillY: 424 },
};

const PILL_WIDTH = 44;
const PILL_HEIGHT = 22;

const MAP_PALETTE = {
  light: {
    empty: '#F0ECE4',
    stroke: '#FAF8F3',
    selectedStroke: '#16324F',
    hoverStroke: '#1A3A5C',
    leader: '#78716C',
    low: { fill: '#E6E0D3', text: '#1B2430' },
    mid: { fill: '#9AC9CA', text: '#0F3D40' },
    high: { fill: '#1A6B70', text: '#FFFFFF' },
    gastoLow: { fill: '#1A6B70', text: '#FFFFFF' },
    gastoMid: { fill: '#9AC9CA', text: '#0F3D40' },
    gastoHigh: { fill: '#E09F3E', text: '#2C1B05' },
  },
  dark: {
    empty: '#131C27',
    stroke: '#0E151D',
    selectedStroke: '#F8FAFC',
    hoverStroke: '#94A3B8',
    leader: '#64748B',
    low: { fill: '#223246', text: '#E8EDF2' },
    mid: { fill: '#245A61', text: '#E6F4F4' },
    high: { fill: '#3DA5AC', text: '#0E151D' },
    gastoLow: { fill: '#3DA5AC', text: '#0E151D' },
    gastoMid: { fill: '#245A61', text: '#E6F4F4' },
    gastoHigh: { fill: '#B4761C', text: '#FFFBEB' },
  },
} as const;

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
        ? `R$ ${Math.round(row.gastoMedioAnual / 1000)} mil`
        : '—';
    case 'atuacao':
      return formatScore(row.atuacaoMedia);
    case 'selos':
      return `${Math.round(row.selosPct)}%`;
  }
}

function resolveColorBand(
  ratio: number,
  metric: MapMetric,
  isDark: boolean
): { fill: string; text: string } {
  const pal = isDark ? MAP_PALETTE.dark : MAP_PALETTE.light;
  if (metric === 'gasto') {
    if (ratio <= 0.35) return pal.gastoLow;
    if (ratio <= 0.65) return pal.gastoMid;
    return pal.gastoHigh;
  }
  if (ratio >= 0.67) return pal.high;
  if (ratio >= 0.33) return pal.mid;
  return pal.low;
}

interface BrazilPoliticalMapProps {
  rows: StateRankingRow[];
  selectedYear?: 'mandato' | number;
}

export function BrazilPoliticalMap({
  rows,
  selectedYear = 'mandato',
}: BrazilPoliticalMapProps) {
  const { theme } = useAppContext();
  const isDark = theme === 'dark';
  const pal = isDark ? MAP_PALETTE.dark : MAP_PALETTE.light;

  const [metric, setMetric] = useState<MapMetric>('media');
  const [selectedUf, setSelectedUf] = useState<string>(rows[0]?.uf ?? 'SP');
  const [hoveredUf, setHoveredUf] = useState<string | null>(null);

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
  const previewRow = (hoveredUf ? byUf.get(hoveredUf) : null) ?? activeRow;

  const sortedUfsForSelect = useMemo(
    () => [...rows].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [rows]
  );

  const metricLabels: Record<MapMetric, string> = {
    media: 'Nota média (0–10)',
    gasto: 'Gasto médio anual',
    atuacao: 'Atuação média',
    selos: '% com Selo',
  };

  const legendItems =
    metric === 'gasto'
      ? [
          { label: 'Menor gasto médio', color: pal.gastoLow.fill },
          { label: 'Intermediário', color: pal.gastoMid.fill },
          { label: 'Maior gasto médio', color: pal.gastoHigh.fill },
        ]
      : [
          { label: 'Menor faixa', color: pal.low.fill },
          { label: 'Intermediária', color: pal.mid.fill },
          { label: 'Maior faixa', color: pal.high.fill },
        ];

  const handleSelectKeyDown = (
    e: KeyboardEvent<SVGElement>,
    uf: string
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedUf(uf);
    }
  };

  const getBandForUf = (uf: string) => {
    const data = byUf.get(uf);
    if (!data) return { fill: pal.empty, text: isDark ? '#64748B' : '#78716C' };
    const val = getMetricValue(data, metric);
    const ratio = maxVal > minVal ? (val - minVal) / (maxVal - minVal) : 0.5;
    return resolveColorBand(ratio, metric, isDark);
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

      {/* Seletor rápido de UF para mobile */}
      {sortedUfsForSelect.length > 0 && (
        <div className="sm:hidden">
          <label
            htmlFor="mobile-map-uf-select"
            className="mb-1 block text-[11px] font-medium text-[#57606A] dark:text-[#94A3B8]"
          >
            Selecionar estado rapidamente
          </label>
          <select
            id="mobile-map-uf-select"
            value={activeRow?.uf ?? ''}
            onChange={(e) => setSelectedUf(e.target.value)}
            className="w-full rounded border border-[#DDD6C7] bg-[#F4F1EA] px-3 py-2 text-xs text-[#1B2430] focus:border-[#1A6B70] focus:outline-none dark:border-[#273649] dark:bg-[#0E151D] dark:text-[#E8EDF2]"
          >
            {sortedUfsForSelect.map((r) => (
              <option key={r.uf} value={r.uf}>
                {r.nome} ({r.uf}) — {formatMetricShort(r, metric)}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Mapa Vetorial SVG Real do Brasil (27 UFs) */}
        <div className="lg:col-span-7">
          {previewRow && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-[#DDD6C7]/70 bg-[#F4F1EA]/70 px-3 py-1.5 text-xs dark:border-[#273649] dark:bg-[#0E151D]">
              <span className="font-medium text-[#1B2430] dark:text-[#E8EDF2]">
                {previewRow.nome} ({previewRow.uf})
                <span className="ml-1.5 text-[11px] font-normal text-[#57606A] dark:text-[#94A3B8]">
                  {hoveredUf ? '· visualizando' : '· selecionado'}
                </span>
              </span>
              <span className="font-mono font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
                {metricLabels[metric]}: {formatMetricShort(previewRow, metric)}
              </span>
            </div>
          )}

          <div className="mx-auto w-full max-w-[540px]">
            <svg
              viewBox="0 0 700 639"
              role="img"
              aria-label={`Mapa geográfico do Brasil exibindo ${metricLabels[metric]} das bancadas estaduais`}
              className="h-auto w-full select-none"
            >
              {/* 1. Caminhos geográficos das 27 UFs */}
              <g>
                {brazilMap.locations.map((loc) => {
                  const uf = loc.id.toUpperCase();
                  const data = byUf.get(uf);
                  const band = getBandForUf(uf);
                  const isSelected = activeRow?.uf === uf;
                  const isHovered = hoveredUf === uf;
                  const strokeColor = isSelected
                    ? pal.selectedStroke
                    : isHovered
                      ? pal.hoverStroke
                      : pal.stroke;
                  const strokeWidth = isSelected ? 2.4 : isHovered ? 1.8 : 1.1;

                  if (!data || uf === 'DF') {
                    return (
                      <path
                        key={uf}
                        d={loc.path}
                        fill={data ? band.fill : pal.empty}
                        stroke={pal.stroke}
                        strokeWidth={1}
                        aria-hidden="true"
                      />
                    );
                  }

                  return (
                    <path
                      key={uf}
                      d={loc.path}
                      fill={band.fill}
                      stroke={strokeColor}
                      strokeWidth={strokeWidth}
                      strokeLinejoin="round"
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${data.nome} (${uf}): ${metricLabels[metric]} ${formatMetricShort(data, metric)}`}
                      onClick={() => setSelectedUf(uf)}
                      onKeyDown={(e) => handleSelectKeyDown(e, uf)}
                      onMouseEnter={() => setHoveredUf(uf)}
                      onMouseLeave={() => setHoveredUf(null)}
                      onFocus={() => setHoveredUf(uf)}
                      onBlur={() => setHoveredUf(null)}
                      className="cursor-pointer transition-[fill,stroke] duration-150 focus:outline-none"
                    >
                      <title>
                        {`${data.nome} (${uf}) — ${metricLabels[metric]}: ${formatMetricShort(data, metric)}`}
                      </title>
                    </path>
                  );
                })}
              </g>

              {/* 2. Contorno da UF selecionada por cima para máxima nitidez */}
              {activeRow &&
                (() => {
                  const selLoc = brazilMap.locations.find(
                    (l) => l.id.toUpperCase() === activeRow.uf
                  );
                  if (!selLoc || activeRow.uf === 'DF') return null;
                  return (
                    <path
                      d={selLoc.path}
                      fill="none"
                      stroke={pal.selectedStroke}
                      strokeWidth={2.5}
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                  );
                })()}

              {/* 3. Siglas dos estados interiores */}
              <g pointerEvents="none">
                {Object.entries(INTERIOR_LABELS).map(([uf, pos]) => {
                  const band = getBandForUf(uf);
                  return (
                    <text
                      key={uf}
                      x={pos.x}
                      y={pos.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={uf === 'AM' || uf === 'PA' || uf === 'MT' || uf === 'MG' || uf === 'BA' ? 14 : 12}
                      fontWeight={700}
                      fontFamily="var(--font-mono), monospace"
                      fill={band.text}
                    >
                      {uf}
                    </text>
                  );
                })}
              </g>

              {/* 4. Marcador destacado e clicável para o Distrito Federal (DF) */}
              {(() => {
                const data = byUf.get('DF');
                const band = getBandForUf('DF');
                const isSelected = activeRow?.uf === 'DF';
                const isHovered = hoveredUf === 'DF';
                return (
                  <g
                    role={data ? 'button' : undefined}
                    tabIndex={data ? 0 : undefined}
                    aria-pressed={data ? isSelected : undefined}
                    aria-label={
                      data
                        ? `${data.nome} (DF): ${metricLabels[metric]} ${formatMetricShort(data, metric)}`
                        : 'Distrito Federal (DF) sem dados no filtro atual'
                    }
                    onClick={data ? () => setSelectedUf('DF') : undefined}
                    onKeyDown={
                      data ? (e) => handleSelectKeyDown(e, 'DF') : undefined
                    }
                    onMouseEnter={data ? () => setHoveredUf('DF') : undefined}
                    onMouseLeave={data ? () => setHoveredUf(null) : undefined}
                    onFocus={data ? () => setHoveredUf('DF') : undefined}
                    onBlur={data ? () => setHoveredUf(null) : undefined}
                    className={
                      data ? 'cursor-pointer focus:outline-none' : undefined
                    }
                  >
                    <circle
                      cx={DF_CENTER.x}
                      cy={DF_CENTER.y}
                      r={isSelected ? 15 : 13}
                      fill={band.fill}
                      stroke={
                        isSelected
                          ? pal.selectedStroke
                          : isHovered
                            ? pal.hoverStroke
                            : pal.stroke
                      }
                      strokeWidth={isSelected ? 2.6 : 1.5}
                    />
                    <text
                      x={DF_CENTER.x}
                      y={DF_CENTER.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={10}
                      fontWeight={700}
                      fontFamily="var(--font-mono), monospace"
                      fill={band.text}
                      pointerEvents="none"
                    >
                      DF
                    </text>
                    {data && (
                      <title>
                        {`${data.nome} (DF) — ${metricLabels[metric]}: ${formatMetricShort(data, metric)}`}
                      </title>
                    )}
                  </g>
                );
              })()}

              {/* 5. Rótulos externos clicáveis com linha guia para estados litorâneos pequenos */}
              <g>
                {Object.entries(COASTAL_CALLOUTS).map(([uf, c]) => {
                  const data = byUf.get(uf);
                  const band = getBandForUf(uf);
                  const isSelected = activeRow?.uf === uf;
                  const isHovered = hoveredUf === uf;
                  const pillCenterY = c.pillY + PILL_HEIGHT / 2;

                  return (
                    <g key={uf}>
                      <line
                        x1={c.anchorX}
                        y1={c.anchorY}
                        x2={c.pillX}
                        y2={pillCenterY}
                        stroke={isSelected ? pal.selectedStroke : pal.leader}
                        strokeWidth={isSelected ? 1.8 : 1}
                        strokeDasharray={isSelected ? undefined : '2 2'}
                        pointerEvents="none"
                      />
                      <circle
                        cx={c.anchorX}
                        cy={c.anchorY}
                        r={2.5}
                        fill={isSelected ? pal.selectedStroke : pal.leader}
                        pointerEvents="none"
                      />
                      <g
                        aria-hidden="true"
                        onClick={data ? () => setSelectedUf(uf) : undefined}
                        onMouseEnter={
                          data ? () => setHoveredUf(uf) : undefined
                        }
                        onMouseLeave={
                          data ? () => setHoveredUf(null) : undefined
                        }
                        className={data ? 'cursor-pointer' : undefined}
                      >
                        <rect
                          x={c.pillX}
                          y={c.pillY}
                          width={PILL_WIDTH}
                          height={PILL_HEIGHT}
                          rx={4}
                          fill={band.fill}
                          stroke={
                            isSelected
                              ? pal.selectedStroke
                              : isHovered
                                ? pal.hoverStroke
                                : isDark
                                  ? '#273649'
                                  : '#D5CEC0'
                          }
                          strokeWidth={isSelected ? 2.2 : 1.1}
                        />
                        <text
                          x={c.pillX + PILL_WIDTH / 2}
                          y={pillCenterY}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize={11}
                          fontWeight={700}
                          fontFamily="var(--font-mono), monospace"
                          fill={band.text}
                          pointerEvents="none"
                        >
                          {uf}
                        </text>
                        {data && (
                          <title>
                            {`${data.nome} (${uf}) — ${metricLabels[metric]}: ${formatMetricShort(data, metric)}`}
                          </title>
                        )}
                      </g>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* Legenda sincronizada com exatamente os mesmos hexes do mapa */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
            {legendItems.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-3 w-3 rounded-sm border border-black/15 dark:border-white/20"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
              </span>
            ))}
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
                    {activeRow.diamanteCount}D · {activeRow.ouroCount}O ·{' '}
                    {activeRow.prataCount}P · {activeRow.bronzeCount}B (
                    {activeRow.selosPct}%)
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
                href={
                  selectedYear === 'mandato'
                    ? `/ranking?uf=${activeRow.uf}`
                    : `/ranking?uf=${activeRow.uf}&ano=${selectedYear}`
                }
                className="inline-flex w-full items-center justify-center rounded bg-[#1A6B70] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#145559] dark:bg-[#3DA5AC] dark:text-[#0E151D] dark:hover:bg-[#52B8BF]"
              >
                Ver bancada completa de {activeRow.uf}
                {selectedYear === 'mandato' ? '' : ` (${selectedYear})`} →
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
