import type { Metadata } from 'next';
import { AwardsView } from '@/components/AwardsView';
import { computeAwardsSummary } from '@/lib/awards';
import { getServerSnapshot } from '@/lib/snapshotServer';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Premiações do Congresso em Números — Desempenho Parlamentar',
  description:
    'Prêmios de Desempenho Parlamentar do Congresso em Números: reconhecimento 100% automatizado dos melhores parlamentares, partidos, coligações e estados por ano e por legislatura (Metodologia v2.0).',
  alternates: {
    canonical: '/premiacoes',
  },
  openGraph: {
    title: 'Premiações do Congresso em Números',
    description:
      'Prêmios de Desempenho Parlamentar (Câmara, Senado, Partidos, Coligações e Estados) com base em dados oficiais auditáveis.',
  },
};

export default function PremiacoesPage() {
  const snap = getServerSnapshot();
  const items = snap?.items ?? [];
  const summary = computeAwardsSummary(items);

  return <AwardsView summary={summary} updatedAt={snap?.updatedAt ?? null} />;
}
