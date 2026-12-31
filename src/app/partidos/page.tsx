import type { Metadata } from 'next';
import { PartyRankingView } from '@/components/PartyRankingView';
import { getPartiesInitialData } from '@/lib/snapshotServer';

export const metadata: Metadata = {
  title: 'Ranking Partidário — Partidos e Coligações',
  description:
    'Compare a média e a mediana da Nota Objetiva por Partido e por Federação/Coligação no Congresso Nacional, com contagem de Selos Diamante, Ouro, Prata e Bronze.',
  alternates: {
    canonical: '/partidos',
  },
};

export default function PartyRankingPage() {
  const initialData = getPartiesInitialData();
  return <PartyRankingView initialData={initialData} />;
}
