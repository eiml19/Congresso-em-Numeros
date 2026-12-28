import type { Metadata } from 'next';
import { StateRankingView } from '@/components/StateRankingView';

export const metadata: Metadata = {
  title: 'Ranking dos Estados — Bancadas Federais',
  description:
    'Compare o desempenho técnico médio e mediano das bancadas federais dos 26 estados e do Distrito Federal na Câmara dos Deputados e no Senado Federal.',
};

export default function EstadosPage() {
  return <StateRankingView />;
}
