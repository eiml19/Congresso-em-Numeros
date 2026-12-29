import type { Metadata } from 'next';
import { RankingDashboard } from '@/components/RankingDashboard';
import { getRankingInitialData } from '@/lib/snapshotServer';

export const metadata: Metadata = {
  title: 'Ranking de Deputados e Senadores',
  description:
    'Consulte e filtre todos os 513 deputados federais e 81 senadores por Nota Objetiva (0–10), Match Ideológico (0–100%), partido, estado, gênero e integridade.',
  alternates: {
    canonical: '/ranking',
  },
};

export default function RankingPage() {
  const initialData = getRankingInitialData();
  return <RankingDashboard initialData={initialData} />;
}
