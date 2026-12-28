import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fetchLiveParliamentarianDetail } from '@/services/officialApis';
import { formatScore, getHouseLabel } from '@/lib/scoring';
import {
  SITE_URL,
  isValidParliamentarianId,
  serializeJsonLd,
} from '@/lib/siteConfig';
import { ParliamentarianProfileView } from '@/components/ParliamentarianProfileView';

export const dynamic = 'force-dynamic';

const getParliamentarianDetail = cache(async (id: string) => {
  if (!isValidParliamentarianId(id)) return null;
  return fetchLiveParliamentarianDetail(id);
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const p = await getParliamentarianDetail(id);

  if (!p) {
    return {
      title: 'Parlamentar não encontrado',
      robots: { index: false, follow: false },
    };
  }

  const scoreLabel = p.excludedFromRanking
    ? 'Fora do Ranking'
    : `Nota ${formatScore(p.objectiveScore)}`;

  const title = `${p.nome} (${p.partido}-${p.uf}) · ${scoreLabel}`;
  const description = `Ficha técnica auditável de ${p.nome} (${getHouseLabel(p.casa)}, ${p.partido}-${p.uf}): atuação, produção legislativa, eficiência de gastos, transparência, privilégios e match ideológico.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/parlamentar/${encodeURIComponent(p.id)}`,
    },
    openGraph: {
      type: 'profile',
      title: `${title} — Congresso em Números`,
      description,
      url: `${SITE_URL}/parlamentar/${encodeURIComponent(p.id)}`,
    },
  };
}

export default async function ParliamentarianPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parliamentarian = await getParliamentarianDetail(id);

  if (!parliamentarian) {
    notFound();
  }

  const personJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: parliamentarian.nome,
    jobTitle: parliamentarian.cargo,
    affiliation: {
      '@type': 'Organization',
      name: `${parliamentarian.partido} (${getHouseLabel(parliamentarian.casa)})`,
    },
    url: `${SITE_URL}/parlamentar/${encodeURIComponent(parliamentarian.id)}`,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(personJsonLd) }}
      />
      <ParliamentarianProfileView parliamentarian={parliamentarian} />
    </>
  );
}
