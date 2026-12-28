import type { Metadata } from 'next';
import { CompareView } from '@/components/CompareView';

export const metadata: Metadata = {
  title: 'Comparador Lado a Lado de Parlamentares',
  description:
    'Compare até 3 deputados federais ou senadores simultaneamente nos 5 pilares objetivos, gastos da cota parlamentar, votações e 8 eixos ideológicos.',
  alternates: {
    canonical: '/comparar',
  },
};

export default function ComparePage() {
  return <CompareView />;
}
