'use client';

import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { formatScore } from '@/lib/scoring';

interface CompareSeriesItem {
  id: string;
  nome: string;
  partido: string;
  uf: string;
}

interface CompareRadarChartProps {
  data: Array<Record<string, string | number>>;
  selected: CompareSeriesItem[];
  seriesColors: string[];
  isDark: boolean;
}

export default function CompareRadarChart({
  data,
  selected,
  seriesColors,
  isDark,
}: CompareRadarChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart data={data} outerRadius="68%">
        <PolarGrid stroke={isDark ? '#273649' : '#DDD6C7'} />
        <PolarAngleAxis
          dataKey="pillar"
          tick={{
            fill: isDark ? '#DDD6C7' : '#1B2430',
            fontSize: 12,
            fontWeight: 500,
          }}
        />
        <PolarRadiusAxis
          angle={90}
          domain={[0, 10]}
          tickCount={6}
          tick={{
            fill: isDark ? '#94A3B8' : '#57606A',
            fontSize: 10,
          }}
        />
        {selected.map((p, idx) => (
          <Radar
            key={p.id}
            name={`${p.nome} (${p.partido}-${p.uf})`}
            dataKey={`p${idx}`}
            stroke={seriesColors[idx]}
            fill={seriesColors[idx]}
            fillOpacity={0.12}
            strokeWidth={2}
          />
        ))}
        <Legend wrapperStyle={{ fontSize: '12px' }} />
        <Tooltip
          formatter={(value: number) => [`${formatScore(value)} / 10`]}
          contentStyle={{
            backgroundColor: isDark ? '#151F2B' : '#FFFFFF',
            borderColor: isDark ? '#273649' : '#DDD6C7',
            color: isDark ? '#E8EDF2' : '#1B2430',
            borderRadius: '2px',
            fontSize: '12px',
          }}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}
