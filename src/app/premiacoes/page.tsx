import type { Metadata } from 'next';
import { AwardsView } from '@/components/AwardsView';
import { computeAwardsSummary } from '@/lib/awards';
import { getServerSnapshot } from '@/lib/snapshotServer';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Premiações — Melhores Parlamentares do Ano e da Legislatura',
  description:
    'Premiação 100% automatizada dos parlamentares com maior Nota de Desempenho (Metodologia v2.0) na Câmara e no Senado, por ano e por legislatura, entre parlamentares sem condenação enquadrada.',
  alternates: {
    canonical: '/premiacoes',
  },
  openGraph: {
    title: 'Premiações — Congresso em Números',
    description:
      'Melhores Deputados(as) e Senadores(as) do Ano e da 57.ª Legislatura com base em dados oficiais auditáveis.',
  },
};

export default function PremiacoesPage() {
  const snap = getServerSnapshot();
  const items = snap?.items ?? [];
  const summary = computeAwardsSummary(items);

  return <AwardsView summary={summary} updatedAt={snap?.updatedAt ?? null} />;
}
