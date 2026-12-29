import type { Metadata } from 'next';
import { GovernanceView } from '@/components/GovernanceView';

export const metadata: Metadata = {
  title: 'Governança e Independência',
  description:
    'Princípios editoriais, ausência de financiamento partidário, critérios de revisão metodológica, política de correção e conformidade LGPD/LAI.',
};

export default function GovernancePage() {
  return <GovernanceView />;
}
