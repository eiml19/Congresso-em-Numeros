'use client';

import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '@/lib/scoring';
import type { HouseType, YearlyMandatePoint } from '@/types/parliament';

interface ProfileYearlyChartProps {
  data: YearlyMandatePoint[];
  casa: HouseType;
  isDark: boolean;
  gridColor: string;
  tickColor: string;
  mutedTickColor: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: YearlyMandatePoint }>;
  casa: HouseType;
  isDark: boolean;
}

function YearlyTooltip({ active, payload, casa, isDark }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const activityLabel = casa === 'camara' ? 'eventos' : 'votações nominais';

  return (
    <div
      className={`rounded-sm border px-3 py-2 text-xs shadow-sm ${
        isDark
          ? 'border-[#273649] bg-[#151F2B] text-[#E8EDF2]'
          : 'border-[#DDD6C7] bg-[#FAF8F3] text-[#1B2430]'
      }`}
    >
      <p className="font-mono text-[11px] font-semibold">Ano {point.year}</p>
      {!point.emExercicio ? (
        <p className="mt-1 text-[#57606A] dark:text-[#94A3B8]">
          Sem exercício efetivo neste ano
        </p>
      ) : (
        <div className="mt-1.5 space-y-1">
          <p className="flex items-center justify-between gap-4">
            <span className="text-[#57606A] dark:text-[#94A3B8]">
              Gasto {casa === 'camara' ? 'CEAP' : 'CEAPS'}:
            </span>
            <span className="font-mono font-semibold tabular-nums">
              {formatCurrency(point.gasto)}
            </span>
          </p>
          <p className="flex items-center justify-between gap-4">
            <span className="text-[#57606A] dark:text-[#94A3B8]">
              Presença relativa:
            </span>
            <span className="font-mono font-semibold text-[#1A6B70] tabular-nums dark:text-[#3DA5AC]">
              {point.presencaPct !== null ? `${point.presencaPct}%` : '—'}
            </span>
          </p>
          <p className="text-[11px] text-[#57606A] dark:text-[#94A3B8]">
            {point.participacoes} {activityLabel} · {point.mesesAtivos}/12 meses ativos
          </p>
        </div>
      )}
    </div>
  );
}

export default function ProfileYearlyChart({
  data,
  casa,
  isDark,
  gridColor,
  tickColor,
  mutedTickColor,
}: ProfileYearlyChartProps) {
  const spendColor = isDark ? '#7DA6D2' : '#1A3A5C';
  const presenceColor = isDark ? '#3DA5AC' : '#1A6B70';

  const chartData = data.map((d) => ({
    ...d,
    yearLabel: String(d.year),
    gastoChart: d.emExercicio ? d.gasto : null,
    presencaChart: d.emExercicio ? d.presencaPct : null,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart
        data={chartData}
        margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
      >
        <defs>
          <linearGradient id="yearlySpendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={spendColor} stopOpacity={0.22} />
            <stop offset="95%" stopColor={spendColor} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
        <XAxis
          dataKey="yearLabel"
          tick={{ fill: tickColor, fontSize: 11 }}
        />
        <YAxis
          yAxisId="spend"
          tick={{ fill: mutedTickColor, fontSize: 11 }}
          tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
          width={44}
        />
        <YAxis
          yAxisId="presence"
          orientation="right"
          domain={[0, 100]}
          tick={{ fill: presenceColor, fontSize: 11 }}
          tickFormatter={(v: number) => `${v}%`}
          width={40}
        />
        <Tooltip
          content={<YearlyTooltip casa={casa} isDark={isDark} />}
        />
        <Area
          yAxisId="spend"
          type="monotone"
          dataKey="gastoChart"
          name={`Gasto ${casa === 'camara' ? 'CEAP' : 'CEAPS'}`}
          stroke={spendColor}
          strokeWidth={2}
          fill="url(#yearlySpendFill)"
          connectNulls={false}
          dot={{ r: 3.5, fill: spendColor, strokeWidth: 0 }}
          activeDot={{ r: 5 }}
        />
        <Line
          yAxisId="presence"
          type="monotone"
          dataKey="presencaChart"
          name="Presença relativa (%)"
          stroke={presenceColor}
          strokeWidth={2.2}
          connectNulls={false}
          dot={{ r: 4, fill: presenceColor, strokeWidth: 0 }}
          activeDot={{ r: 5.5 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
