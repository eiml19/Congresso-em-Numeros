import type { Metadata } from 'next';
import { VotesPanelView } from '@/components/VotesPanelView';

export const metadata: Metadata = {
  title: 'Painel de Votações Nominais',
  description:
    'Placares reais, tendências observadas por bancada e votos nominais individuais nos projetos-chave da 57.ª Legislatura (Câmara e Senado).',
};

export default function VotesPage() {
  return <VotesPanelView />;
}
