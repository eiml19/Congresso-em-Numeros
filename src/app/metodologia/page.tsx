import type { Metadata } from 'next';
import { MethodologyView } from '@/components/MethodologyView';

export const metadata: Metadata = {
  title: 'Metodologia Aberta e Fórmula Matemática',
  description:
    'Entenda a fórmula da Nota Objetiva, os 5 pilares técnicos, o fator de integridade judicial, a redistribuição de pesos e as fontes oficiais (Câmara, Senado e CGU).',
  alternates: {
    canonical: '/metodologia',
  },
};

export default function MethodologyPage() {
  return <MethodologyView />;
}
