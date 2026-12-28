'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '@/lib/scoring';

interface SpendingPoint {
  label: string;
  valor: number;
  fill: string;
}

interface ProfileSpendingChartProps {
  data: SpendingPoint[];
  gridColor: string;
  tickColor: string;
  mutedTickColor: string;
  tooltipStyle: Record<string, string>;
}

export default function ProfileSpendingChart({
  data,
  gridColor,
  tickColor,
  mutedTickColor,
  tooltipStyle,
}: ProfileSpendingChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
        <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} />
        <YAxis
          tick={{ fill: mutedTickColor, fontSize: 11 }}
          tickFormatter={(v) => `${Math.round(v / 1000)}k`}
        />
        <Tooltip
          formatter={(value: number) => [formatCurrency(value), 'Valor anual']}
          contentStyle={tooltipStyle}
        />
        <Bar dataKey="valor" radius={[2, 2, 0, 0]} maxBarSize={68}>
          {data.map((entry) => (
            <Cell key={entry.label} fill={entry.fill} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
