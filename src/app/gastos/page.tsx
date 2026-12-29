import type { Metadata } from 'next';
import { SpendingPanelView } from '@/components/SpendingPanelView';

export const metadata: Metadata = {
  title: 'Painel Financeiro',
  description:
    'Evolução anual das cotas parlamentares (CEAP e CEAPS), composição por rubrica, emendas CGU e sinais estatísticos para análise pública.',
};

export default function SpendingPage() {
  return <SpendingPanelView />;
}
