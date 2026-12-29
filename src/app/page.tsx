import type { Metadata } from 'next';
import { HomeOverview } from '@/components/HomeOverview';
import { SITE_URL, serializeJsonLd } from '@/lib/siteConfig';
import { getHomeInitialData } from '@/lib/snapshotServer';

export const metadata: Metadata = {
  title: 'Congresso em Números — Transparência e Avaliação Isenta',
  description:
    'Avalie deputados federais e senadores com dois índices independentes: Nota Objetiva fixa (0–10) baseada em APIs oficiais e Match Ideológico personalizado em 8 eixos.',
  alternates: {
    canonical: '/',
  },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'Congresso em Números',
      url: SITE_URL,
      inLanguage: 'pt-BR',
      description:
        'Plataforma independente de avaliação parlamentar com separação matemática entre mérito técnico e alinhamento ideológico.',
    },
    {
      '@type': 'Dataset',
      name: 'Avaliação Objetiva do Congresso Nacional (Câmara e Senado)',
      description:
        'Indicadores consolidados de atuação legislativa, produção técnica, eficiência de gastos (CEAP/CEAPS), transparência de emendas (CGU), privilégios e integridade judicial.',
      url: `${SITE_URL}/ranking`,
      inLanguage: 'pt-BR',
      isAccessibleForFree: true,
      creator: {
        '@type': 'Organization',
        name: 'Congresso em Números',
      },
    },
  ],
};

export default function HomePage() {
  const initialData = getHomeInitialData();
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
      />
      <HomeOverview initialData={initialData} />
    </>
  );
}
