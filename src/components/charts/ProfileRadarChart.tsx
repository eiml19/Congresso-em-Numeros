'use client';

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { formatScore } from '@/lib/scoring';

interface ProfileRadarPoint {
  pillar: string;
  score: number;
  unavailable: boolean;
  fullMark: number;
}

interface ProfileRadarChartProps {
  data: ProfileRadarPoint[];
  name: string;
  strokeColor: string;
  gridColor: string;
  tickColor: string;
  mutedTickColor: string;
  tooltipStyle: Record<string, string>;
}

export default function ProfileRadarChart({
  data,
  name,
  strokeColor,
  gridColor,
  tickColor,
  mutedTickColor,
  tooltipStyle,
}: ProfileRadarChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart data={data} outerRadius="72%">
        <PolarGrid stroke={gridColor} />
        <PolarAngleAxis
          dataKey="pillar"
          tick={{ fill: tickColor, fontSize: 12, fontWeight: 500 }}
        />
        <PolarRadiusAxis
          angle={90}
          domain={[0, 10]}
          tickCount={6}
          tick={{ fill: mutedTickColor, fontSize: 10 }}
        />
        <Radar
          name={name}
          dataKey="score"
          stroke={strokeColor}
          fill={strokeColor}
          fillOpacity={0.18}
          strokeWidth={2}
        />
        <Tooltip
          formatter={(
            value: number,
            _name: string,
            item: { payload?: { unavailable?: boolean } }
          ) =>
            item?.payload?.unavailable
              ? ['Sem dados na API oficial', 'Status']
              : [`${formatScore(value)} / 10`, 'Nota']
          }
          contentStyle={tooltipStyle}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}
