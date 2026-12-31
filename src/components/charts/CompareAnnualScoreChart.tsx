'use client';

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatScore } from '@/lib/scoring';
import type { Parliamentarian } from '@/types/parliament';

interface CompareAnnualScoreChartProps {
  selected: Parliamentarian[];
  seriesColors: string[];
  isDark: boolean;
  gridColor: string;
  tickColor: string;
}

const YEARS = [2023, 2024, 2025, 2026];

export default function CompareAnnualScoreChart({
  selected,
  seriesColors,
  isDark,
  gridColor,
  tickColor,
}: CompareAnnualScoreChartProps) {
  const data = YEARS.map((year) => {
    const row: Record<string, string | number | null> = {
      year: year === 2026 ? '2026*' : String(year),
    };
    for (const p of selected) {
      const rec = p.yearlyScores?.find((ys) => ys.year === year);
      row[p.id] = rec?.eligible && rec.score !== null ? rec.score : null;
    }
    return row;
  });

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
        <XAxis dataKey="year" tick={{ fill: tickColor, fontSize: 11 }} />
        <YAxis
          domain={[0, 10]}
          ticks={[0, 2, 4, 6, 8, 10]}
          tick={{ fill: tickColor, fontSize: 11 }}
          width={32}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: isDark ? '#151F2B' : '#FAF8F3',
            borderColor: isDark ? '#273649' : '#DDD6C7',
            borderRadius: '2px',
            fontSize: '12px',
            color: isDark ? '#E8EDF2' : '#1B2430',
          }}
          formatter={(value: number | string) =>
            typeof value === 'number' ? formatScore(value) : 'Sem exercício'
          }
        />
        <Legend wrapperStyle={{ fontSize: '11px' }} />
        {selected.map((p, idx) => (
          <Line
            key={p.id}
            type="monotone"
            dataKey={p.id}
            name={p.nome}
            stroke={seriesColors[idx % seriesColors.length]}
            strokeWidth={2.4}
            dot={{ r: 4, fill: seriesColors[idx % seriesColors.length] }}
            activeDot={{ r: 6 }}
            connectNulls={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
