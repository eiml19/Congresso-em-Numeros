import { Suspense } from 'react';
import type { Metadata } from 'next';
import { RankingDashboard } from '@/components/RankingDashboard';

export const metadata: Metadata = {
  title: 'Ranking de Deputados e Senadores',
  description:
    'Consulte e filtre todos os 513 deputados federais e 81 senadores por Nota Objetiva (0–10), Match Ideológico (0–100%), partido, estado, gênero e integridade.',
  alternates: {
    canonical: '/ranking',
  },
};

export default function RankingPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center font-mono text-xs text-[#57606A] dark:text-[#94A3B8]">
          Carregando ranking...
        </div>
      }
    >
      <RankingDashboard />
    </Suspense>
  );
}
