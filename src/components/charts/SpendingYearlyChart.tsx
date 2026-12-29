'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { YearlyHouseSpendingPoint } from '@/lib/spendingAnalytics';

interface SpendingYearlyChartProps {
  data: YearlyHouseSpendingPoint[];
  isDark: boolean;
}

export default function SpendingYearlyChart({
  data,
  isDark,
}: SpendingYearlyChartProps) {
  const chartData = data.map((d) => ({
    year: String(d.year),
    camaraMi: Math.round((d.camaraTotal / 1_000_000) * 10) / 10,
    senadoMi: Math.round((d.senadoTotal / 1_000_000) * 10) / 10,
  }));

  const gridColor = isDark ? '#273649' : '#DDD6C7';
  const tickColor = isDark ? '#94A3B8' : '#57606A';

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={chartData}
        margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
        <XAxis
          dataKey="year"
          tick={{ fill: tickColor, fontSize: 12 }}
          axisLine={{ stroke: gridColor }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: tickColor, fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v} mi`}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: isDark ? '#151F2B' : '#FAF8F3',
            borderColor: gridColor,
            color: isDark ? '#E8EDF2' : '#1B2430',
            borderRadius: '2px',
            fontSize: '12px',
          }}
          formatter={(value: number, name: string) => [
            `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi`,
            name === 'camaraMi' ? 'Câmara (CEAP)' : 'Senado (CEAPS)',
          ]}
        />
        <Legend
          wrapperStyle={{ fontSize: '11px' }}
          formatter={(val) =>
            val === 'camaraMi' ? 'Câmara (CEAP)' : 'Senado (CEAPS)'
          }
        />
        <Bar
          dataKey="camaraMi"
          fill={isDark ? '#3DA5AC' : '#1A6B70'}
          radius={[2, 2, 0, 0]}
        />
        <Bar
          dataKey="senadoMi"
          fill={isDark ? '#7DA6D2' : '#1A3A5C'}
          radius={[2, 2, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
