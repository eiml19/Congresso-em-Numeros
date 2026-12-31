'use client';

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatScore } from '@/lib/scoring';
import type { HouseType, YearlyScoreRecord } from '@/types/parliament';

interface ProfileAnnualScoreChartProps {
  yearlyScores: YearlyScoreRecord[];
  houseAverages?: Record<number, number>;
  mandateScore: number;
  casa: HouseType;
  isDark: boolean;
  gridColor: string;
  tickColor: string;
}

interface ChartDatum {
  year: number;
  yearLabel: string;
  score: number | null;
  houseAvg: number | null;
  record: YearlyScoreRecord;
}

function AnnualTooltip({
  active,
  payload,
  casa,
  isDark,
}: {
  active?: boolean;
  payload?: Array<{ payload?: ChartDatum }>;
  casa: HouseType;
  isDark: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  const r = d.record;

  return (
    <div
      className={`min-w-[200px] rounded-sm border px-3 py-2.5 text-xs shadow-sm ${
        isDark
          ? 'border-[#273649] bg-[#151F2B] text-[#E8EDF2]'
          : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#1B2430]'
      }`}
    >
      <p className="font-mono text-[11px] font-semibold">
        Ano {d.year}
        {r.isClosingYear ? ' (em fechamento)' : ''}
      </p>
      {!r.eligible || r.score === null ? (
        <div className="mt-1 space-y-0.5 text-[#57606A] dark:text-[#94A3B8]">
          <p className="font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
            {r.leaveReason ||
            r.reason?.toLowerCase().includes('afastamento') ||
            r.reason?.toLowerCase().includes('licença')
              ? 'Afastado / Licença'
              : 'Sem exercício suficiente'}
          </p>
          <p className="text-[11px]">
            {r.reason || 'Sem exercício suficiente no ano'}
            {r.activeDaysInYear !== undefined
              ? ` (${r.activeDaysInYear} dias ativos)`
              : ''}
          </p>
        </div>
      ) : (
        <div className="mt-1.5 space-y-1">
          <p className="flex items-center justify-between gap-4 font-medium">
            <span>Nota no ano:</span>
            <span className="font-serif text-sm font-bold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
              {formatScore(r.score)}
            </span>
          </p>
          {r.isPartialYear && r.activeDaysInYear !== undefined && (
            <p className="text-[10px] text-[#92400E] dark:text-[#FDE68A]">
              Exercício parcial: {r.activeDaysInYear} dias efetivos no ano
              (normalização pro-rata)
            </p>
          )}
          {d.houseAvg !== null && (
            <p className="flex items-center justify-between gap-4 text-[11px] text-[#57606A] dark:text-[#94A3B8]">
              <span>Média {casa === 'camara' ? 'Câmara' : 'Senado'}:</span>
              <span className="font-mono tabular-nums">
                {formatScore(d.houseAvg)}
              </span>
            </p>
          )}
          <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 border-t border-[#DDD6C7] pt-1.5 font-mono text-[10px] text-[#57606A] dark:border-[#273649] dark:text-[#94A3B8]">
            <span>Atuação: {r.pillars.atuacao !== null ? formatScore(r.pillars.atuacao) : '—'}</span>
            <span>Produção: {r.pillars.producao !== null ? formatScore(r.pillars.producao) : '—'}</span>
            <span>Gastos: {r.pillars.gastos !== null ? formatScore(r.pillars.gastos) : '—'}</span>
            <span>Transp.: {r.pillars.transparencia !== null ? formatScore(r.pillars.transparencia) : '—'}</span>
            <span>Mordom.: {r.pillars.mordomias !== null ? formatScore(r.pillars.mordomias) : '—'}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProfileAnnualScoreChart({
  yearlyScores,
  houseAverages,
  mandateScore,
  casa,
  isDark,
  gridColor,
  tickColor,
}: ProfileAnnualScoreChartProps) {
  const scoreColor = isDark ? '#3DA5AC' : '#1A6B70';
  const houseColor = isDark ? '#7DA6D2' : '#1A3A5C';
  const refColor = isDark ? '#E39652' : '#C46D29';

  const data: ChartDatum[] = yearlyScores.map((ys) => ({
    year: ys.year,
    yearLabel: ys.isClosingYear ? `${ys.year}*` : String(ys.year),
    score: ys.eligible ? ys.score : null,
    houseAvg: houseAverages?.[ys.year] ?? null,
    record: ys,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 14, right: 18, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
        <XAxis dataKey="yearLabel" tick={{ fill: tickColor, fontSize: 11 }} />
        <YAxis
          domain={[0, 10]}
          ticks={[0, 2, 4, 6, 8, 10]}
          tick={{ fill: tickColor, fontSize: 11 }}
          width={32}
        />
        <Tooltip content={<AnnualTooltip casa={casa} isDark={isDark} />} />
        <ReferenceLine
          y={mandateScore}
          stroke={refColor}
          strokeDasharray="4 4"
          label={{
            value: `Mandato ${formatScore(mandateScore)}`,
            position: 'insideTopRight',
            fill: refColor,
            fontSize: 10,
          }}
        />
        <Line
          type="monotone"
          dataKey="houseAvg"
          name={`Média ${casa === 'camara' ? 'Câmara' : 'Senado'}`}
          stroke={houseColor}
          strokeWidth={1.8}
          strokeDasharray="5 4"
          dot={{ r: 3, fill: houseColor, strokeWidth: 0 }}
          connectNulls
        />
        <Line
          type="monotone"
          dataKey="score"
          name="Nota no ano"
          stroke={scoreColor}
          strokeWidth={2.6}
          dot={{ r: 4.5, fill: scoreColor, strokeWidth: 0 }}
          activeDot={{ r: 6 }}
          connectNulls={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
