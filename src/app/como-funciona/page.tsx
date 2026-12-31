import type { Metadata } from 'next';
import { HowCongressWorksView } from '@/components/HowCongressWorksView';

export const metadata: Metadata = {
  title: 'Como Funciona o Congresso Nacional — Guia Cívico',
  description:
    'Guia claro, neutro e baseado na Constituição Federal de 1988 sobre o sistema bicameral, diferenças entre Câmara e Senado, tramitação de leis, fiscalização, remuneração, CEAP/CEAPS e prerrogativas parlamentares.',
  alternates: {
    canonical: '/como-funciona',
  },
  openGraph: {
    title: 'Como Funciona o Congresso Nacional — Congresso em Números',
    description:
      'Entenda o papel da Câmara dos Deputados e do Senado Federal, como nasce uma lei, o que são emendas parlamentares e a diferença entre salário, verbas de mandato e prerrogativas constitucionais.',
    type: 'article',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Como Funciona o Congresso Nacional — Congresso em Números',
    description:
      'Guia cívico objetivo baseado na Constituição de 1988 sobre o funcionamento do Poder Legislativo federal.',
  },
};

export default function ComoFuncionaPage() {
  return <HowCongressWorksView />;
}
